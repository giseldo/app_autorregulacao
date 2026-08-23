"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type GoalActionState = { error?: string; success?: string } | undefined;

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

  const { data: enrollment } = await supabase
    .from("enrollments")
    .select("course_id")
    .eq("student_id", profile.id)
    .limit(1)
    .maybeSingle();

  const { error } = await supabase.from("study_goals").insert({
    student_id: profile.id,
    course_id: enrollment?.course_id ?? null,
    recommendation_id: recommendationId,
    constructo,
    titulo,
    detalhe,
    prazo,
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
  return { success: "Meta criada. Volte aqui para registrar como foi." };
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
  return { success: status === "concluida" ? "Meta concluída! 🎉" : "Meta encerrada." };
}
