"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getActiveCourseForStudent } from "@/lib/studentData";
import { buildStudentContext } from "@/lib/chatContext";
import { chatWithLlm, LlmNotConfiguredError } from "@/lib/llm";
import { ALL_CONSTRUCTS } from "@/lib/mslq";

export type GoalActionState = { error?: string; success?: string } | undefined;

function scheduleFields(formData: FormData) {
  const diasSemana = formData
    .getAll("dias_semana")
    .map(Number)
    .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6);
  const horario = ((formData.get("horario") as string) || "").trim() || null;
  const rawDuration = Number(formData.get("duracao_minutos"));
  const duration = Number.isInteger(rawDuration) && rawDuration >= 5 && rawDuration <= 480 ? rawDuration : null;
  return {
    dias_semana: [...new Set(diasSemana)],
    horario,
    duracao_minutos: duration,
    local_estudo: ((formData.get("local_estudo") as string) || "").trim().slice(0, 160) || null,
    plano_obstaculo: ((formData.get("plano_obstaculo") as string) || "").trim().slice(0, 320) || null,
    lembrete_ativo: formData.get("lembrete_ativo") === "on",
  };
}

/** Cria uma meta de estudo do próprio aluno. Pode nascer solta ou a partir de
 * uma recomendação recebida (recommendation_id + construto vêm do formulário,
 * mas a recomendação é conferida contra o que ele pode ver). */
export async function createGoal(_prev: GoalActionState, formData: FormData): Promise<GoalActionState> {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();

  const titulo = ((formData.get("titulo") as string) || "").trim();
  const detalhe = ((formData.get("detalhe") as string) || "").trim() || null;
  const prazo = ((formData.get("prazo") as string) || "").trim() || null;
  const constructo = ((formData.get("constructo") as string) || "").trim() || null;
  const recommendationId = ((formData.get("recommendation_id") as string) || "").trim() || null;

  if (!titulo) return { error: "Escreva o que você vai fazer." };

  // A RLS já limitaria a leitura, mas checar aqui evita gravar um vínculo com
  // uma recomendação que não é dele (o formulário é do cliente).
  if (recommendationId) {
    const { data: rec } = await supabase
      .from("recommendations")
      .select("id")
      .eq("id", recommendationId)
      .maybeSingle();
    if (!rec) return { error: "Recomendação não encontrada." };
  }

  const course = await getActiveCourseForStudent(profile.id);

  const { error } = await supabase.from("study_goals").insert({
    student_id: profile.id,
    course_id: course?.id ?? null,
    recommendation_id: recommendationId,
    constructo,
    titulo,
    detalhe,
    prazo,
    ...scheduleFields(formData),
  });

  if (error) {
    if (/study_goals/.test(error.message)) {
      return {
        error:
          "A tabela de metas não existe neste banco ainda — rode a migration " +
          "supabase/migrations/0013_study_goals.sql no projeto Supabase.",
      };
    }
    return { error: error.message };
  }

  revalidatePath("/aluno/metas");
  revalidatePath("/aluno");
  return { success: "Meta criada. Volte aqui para registrar como foi." };
}

/** Permite acrescentar ou ajustar o plano semanal de uma meta existente sem
 * recria-la e sem perder seus check-ins. */
export async function updateGoalPlan(_prev: GoalActionState, formData: FormData): Promise<GoalActionState> {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();
  const goalId = ((formData.get("goal_id") as string) || "").trim();
  if (!goalId) return { error: "Meta não informada." };

  const { error } = await supabase
    .from("study_goals")
    .update(scheduleFields(formData))
    .eq("id", goalId)
    .eq("student_id", profile.id)
    .eq("status", "ativa");
  if (error) return { error: error.message };
  revalidatePath("/aluno/metas");
  revalidatePath("/aluno");
  return { success: "Planejamento semanal atualizado." };
}

/** Registra um check-in: o aluno diz se cumpriu o combinado desde a última vez.
 * É daqui que sai o dado de aderência. */
export async function addCheckin(_prev: GoalActionState, formData: FormData): Promise<GoalActionState> {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();

  const goalId = ((formData.get("goal_id") as string) || "").trim();
  const cumpriu = formData.get("cumpriu") === "sim";
  const comentario = ((formData.get("comentario") as string) || "").trim() || null;

  if (!goalId) return { error: "Meta não informada." };

  const { data: goal } = await supabase
    .from("study_goals")
    .select("id")
    .eq("id", goalId)
    .eq("student_id", profile.id)
    .maybeSingle();

  if (!goal) return { error: "Meta não encontrada." };

  const { error } = await supabase.from("goal_checkins").insert({ goal_id: goalId, cumpriu, comentario });
  if (error) return { error: error.message };

  revalidatePath("/aluno/metas");
  revalidatePath("/aluno");
  return { success: cumpriu ? "Registrado. Bom trabalho! 💪" : "Registrado — o que atrapalhou?" };
}

/** Fecha a meta como concluída ou abandonada. Abandonar é um resultado
 * legítimo e informativo: é dado de aderência, não fracasso a esconder. */
export async function closeGoal(_prev: GoalActionState, formData: FormData): Promise<GoalActionState> {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();

  const goalId = ((formData.get("goal_id") as string) || "").trim();
  const status = (formData.get("status") as string) === "abandonada" ? "abandonada" : "concluida";
  if (!goalId) return { error: "Meta não informada." };

  const { error } = await supabase
    .from("study_goals")
    .update({ status, closed_at: new Date().toISOString() })
    .eq("id", goalId)
    .eq("student_id", profile.id);

  if (error) return { error: error.message };

  revalidatePath("/aluno/metas");
  revalidatePath("/aluno");
  return { success: status === "concluida" ? "Meta concluída! 🎉" : "Meta encerrada." };
}

export type GoalSuggestion = {
  error?: string;
  titulo?: string;
  detalhe?: string;
  constructo?: string;
  constructoLabel?: string;
};

const CONSTRUCTOS_VALIDOS = new Set(ALL_CONSTRUCTS.map((c) => c.constructo));

/** Extrai o primeiro objeto JSON de uma resposta do LLM, tolerando blocos de
 * código e texto ao redor — modelos pequenos raramente obedecem 100%. */
function extrairJson(texto: string): Record<string, unknown> | null {
  const inicio = texto.indexOf("{");
  const fim = texto.lastIndexOf("}");
  if (inicio === -1 || fim <= inicio) return null;
  try {
    return JSON.parse(texto.slice(inicio, fim + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Sugere UMA meta de estudo com o LLM configurado pelo professor, usando o
 * mesmo contexto real do chatbot (escores, construtos baixos, recomendações já
 * recebidas). Não grava nada: a recomendação vai para o formulário e o aluno
 * decide — a meta criada continua sendo dele. */
export async function suggestGoal(): Promise<GoalSuggestion> {
  const { profile } = await requireProfile("aluno");

  try {
    const contexto = await buildStudentContext(profile.id);
    const listaConstructos = ALL_CONSTRUCTS.map((c) => `"${c.constructo}" (${c.label})`).join(", ");
    const resposta = await chatWithLlm(
      [
        {
          role: "system",
          content:
            "Você é um orientador acadêmico que ajuda universitários a criar metas de estudo PEQUENAS, " +
            "concretas e verificáveis (dá para dizer no fim da semana se aconteceu ou não). " +
            "Responda SOMENTE com um objeto JSON válido, sem nenhum texto fora dele, no formato: " +
            '{"titulo": "...", "detalhe": "...", "constructo": "..."}. ' +
            '"titulo" é uma frase curta de ação (máx. 80 caracteres); "detalhe" diz quando/onde/como em uma frase; ' +
            `"constructo" é exatamente UM destes valores: ${listaConstructos}.`,
        },
        {
          role: "user",
          content:
            contexto +
            "\n\nProponha UMA meta para os próximos 7 dias mirando o construto mais baixo listado acima. " +
            'Responda só o JSON: {"titulo": "...", "detalhe": "...", "constructo": "..."}.',
        },
      ],
      profile.id
    );

    const json = extrairJson(resposta);
    const titulo = typeof json?.titulo === "string" ? json.titulo.trim().slice(0, 140) : "";
    if (!json || !titulo) {
      return { error: "A resposta do modelo veio num formato inesperado. Tente novamente." };
    }

    const detalhe = typeof json?.detalhe === "string" ? json.detalhe.trim().slice(0, 240) : undefined;
    const constructoBruto = typeof json?.constructo === "string" ? json.constructo.trim() : "";
    // Se o modelo inventou um construto fora da lista, seguimos sem ele — a
    // meta vale mais que a etiqueta.
    const constructo = CONSTRUCTOS_VALIDOS.has(constructoBruto) ? constructoBruto : undefined;
    const constructoLabel = constructo
      ? ALL_CONSTRUCTS.find((c) => c.constructo === constructo)?.label
      : undefined;

    return { titulo, detalhe, constructo, constructoLabel };
  } catch (e) {
    if (e instanceof LlmNotConfiguredError) return { error: e.message };
    console.error("[goals] falha ao sugerir meta:", e);
    return { error: "Não consegui gerar a recomendação agora. Tente novamente em instantes." };
  }
}
