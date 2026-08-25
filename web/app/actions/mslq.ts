"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { getOpenRoundForStudent } from "@/lib/rounds";
import { getActiveCourseForStudent } from "@/lib/studentData";
import { hasConsented, TCLE_VERSAO } from "@/lib/consent";

export type MslqFormState = { error?: string } | undefined;

export async function submitMslqApplication(
  _prevState: MslqFormState,
  formData: FormData
): Promise<MslqFormState> {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();

  // O questionário é instrumento de pesquisa: sem o aceite do TCLE em vigor a
  // resposta não pode ser coletada. A tela já esconde o formulário nesse caso;
  // esta é a checagem que vale (o cliente não é confiável).
  if (!(await hasConsented(profile.id))) {
    return { error: "Aceite o Termo de Consentimento Livre e Esclarecido antes de responder." };
  }

  const label = ((formData.get("label") as string) || "").trim() || null;

  const { data: questions, error: questionsError } = await supabase
    .from("mslq_questions")
    .select("id_questao");

  if (questionsError || !questions || questions.length === 0) {
    return { error: "Não foi possível carregar o banco de questões. Tente novamente." };
  }

  const answers: { id_questao: string; valor: number }[] = [];
  for (const q of questions) {
    const raw = formData.get(`q_${q.id_questao}`);
    const valor = raw ? Number(raw) : NaN;
    if (!Number.isFinite(valor) || valor < 1 || valor > 7) {
      return { error: `Responda todas as ${questions.length} perguntas antes de enviar.` };
    }
    answers.push({ id_questao: q.id_questao, valor });
  }

  // Turma ativa (a escolhida no seletor da barra lateral): o aluno pode estar
  // em várias turmas do Classroom, cada uma com o seu limite e a sua rodada.
  const course = await getActiveCourseForStudent(profile.id);

  // Se a turma tem uma rodada aberta agora, a resposta já nasce marcada como
  // pré/pós — é o que faz o questionário respondido dentro do app entrar na
  // análise pré × pós. A rodada é lida aqui no servidor, nunca vem do
  // formulário: o aluno não escolhe em qual rodada está respondendo.
  const aberta = await getOpenRoundForStudent(profile.id);

  // Os campos de rodada só entram quando há rodada: assim o envio continua
  // funcionando mesmo num banco onde a migration 0011 ainda não foi aplicada
  // (nesse caso getOpenRoundForStudent não acha a tabela e devolve null).
  const { data: application, error: appError } = await supabase
    .from("mslq_applications")
    .insert({
      student_id: profile.id,
      course_id: course?.id ?? null,
      label: label ?? aberta?.round.name ?? null,
      ...(aberta ? { round: aberta.round.round, round_id: aberta.round.id } : {}),
    })
    .select("id")
    .single();

  if (appError || !application) {
    return { error: appError?.message ?? "Falha ao salvar a aplicação do questionário." };
  }

  const { error: answersError } = await supabase
    .from("mslq_answers")
    .insert(answers.map((a) => ({ application_id: application.id, ...a })));

  if (answersError) {
    return { error: answersError.message };
  }

  redirect("/aluno/historico?enviado=1");
}

/** Registra o aceite do TCLE em vigor para o aluno logado. Idempotente: se ele
 * já aceitou esta versão, não faz nada (a PK é profile_id + versão). Devolve
 * erro (em vez de engolir) — se o aceite não grava, o aluno fica preso na tela
 * do termo e precisa saber o porquê. */
export async function acceptConsent(): Promise<{ error?: string }> {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();

  const { error } = await supabase
    .from("consents")
    .upsert({ profile_id: profile.id, versao: TCLE_VERSAO }, { onConflict: "profile_id,versao" });

  if (error) {
    console.error("[consent] falha ao registrar aceite:", error);
    return { error: "Não foi possível registrar o seu aceite. Tente novamente e, se persistir, avise o professor." };
  }

  revalidatePath("/aluno/questionario");
  revalidatePath("/aluno/perfil");
  return {};
}
