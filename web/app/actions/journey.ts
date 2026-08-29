"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getActiveCourseForStudent } from "@/lib/studentData";
import { getLatestStudentScores } from "@/lib/studentProfile";
import { challengeForConstruct } from "@/lib/studentChallenges";
import { localDateKey, weekStartKey } from "@/lib/studentSchedule";
import { chatWithLlm, LlmNotConfiguredError } from "@/lib/llm";

export type JourneyActionState = { error?: string; success?: string } | undefined;

function field(formData: FormData, name: string, max = 1000): string {
  return String(formData.get(name) ?? "").trim().slice(0, max);
}

function integerField(formData: FormData, name: string, min: number, max: number): number | null {
  const value = Number(formData.get(name));
  return Number.isInteger(value) && value >= min && value <= max ? value : null;
}

/** Abre uma sessao e redireciona para o cronometro. Todo vinculo com meta e
 * conferido novamente no servidor; o cliente informa apenas os ids. */
export async function startStudySession(
  _prev: JourneyActionState,
  formData: FormData
): Promise<JourneyActionState> {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();
  const conteudo = field(formData, "conteudo", 240);
  const goalId = field(formData, "goal_id", 64) || null;
  const duration = integerField(formData, "duracao", 5, 480);
  const motivation = integerField(formData, "motivacao", 1, 5);
  const difficulty = integerField(formData, "dificuldade", 1, 5);

  if (!conteudo) return { error: "Informe o conteúdo que você estudará." };
  if (!duration) return { error: "Escolha uma duração entre 5 e 480 minutos." };

  if (goalId) {
    const { data: goal } = await supabase
      .from("study_goals")
      .select("id")
      .eq("id", goalId)
      .eq("student_id", profile.id)
      .eq("status", "ativa")
      .maybeSingle();
    if (!goal) return { error: "A meta selecionada não está disponível." };
  }

  const course = await getActiveCourseForStudent(profile.id);
  const { data: session, error } = await supabase
    .from("study_sessions")
    .insert({
      student_id: profile.id,
      goal_id: goalId,
      course_id: course?.id ?? null,
      conteudo,
      duracao_planejada_minutos: duration,
      motivacao_antes: motivation,
      dificuldade_antes: difficulty,
    })
    .select("id")
    .single();

  if (error || !session) return { error: error?.message ?? "Não foi possível iniciar a sessão." };
  revalidatePath("/aluno");
  redirect(`/aluno/sessao/${session.id}`);
}

/** Encerra a sessao com recuperacao ativa e reflexao. A duracao real e
 * calculada a partir do relogio do servidor, sem confiar no navegador. */
export async function finishStudySession(
  _prev: JourneyActionState,
  formData: FormData
): Promise<JourneyActionState> {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();
  const sessionId = field(formData, "session_id", 64);
  if (!sessionId) return { error: "Sessão não informada." };

  const { data: session } = await supabase
    .from("study_sessions")
    .select("id, started_at, status")
    .eq("id", sessionId)
    .eq("student_id", profile.id)
    .maybeSingle();
  if (!session || session.status !== "em_andamento") return { error: "Esta sessão já foi encerrada." };

  const recuperacao = field(formData, "recuperacao", 1600);
  const aprendeu = field(formData, "aprendeu", 1200);
  const duvida = field(formData, "duvida", 1200) || null;
  const proximoPasso = field(formData, "proximo_passo", 800) || null;
  if (!recuperacao || !aprendeu) {
    return { error: "Registre o que conseguiu lembrar e o que aprendeu antes de concluir." };
  }

  const now = new Date();
  const elapsed = Math.max(1, Math.min(720, Math.round((now.getTime() - new Date(session.started_at).getTime()) / 60000)));
  const { error } = await supabase
    .from("study_sessions")
    .update({
      status: "concluida",
      completed_at: now.toISOString(),
      duracao_real_minutos: elapsed,
      recuperacao_texto: recuperacao,
      aprendeu,
      duvida_restante: duvida,
      proximo_passo: proximoPasso,
    })
    .eq("id", sessionId)
    .eq("student_id", profile.id);
  if (error) return { error: error.message };

  revalidatePath("/aluno");
  revalidatePath("/aluno/sessao");
  redirect("/aluno?session=done");
}

export async function cancelStudySession(formData: FormData): Promise<void> {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();
  const sessionId = field(formData, "session_id", 64);
  if (sessionId) {
    await supabase
      .from("study_sessions")
      .update({ status: "cancelada", completed_at: new Date().toISOString() })
      .eq("id", sessionId)
      .eq("student_id", profile.id)
      .eq("status", "em_andamento");
  }
  revalidatePath("/aluno");
  redirect("/aluno/sessao");
}

/** Cria o desafio do construto da recomendacao escolhida ou, sem ela, do
 * construto mais abaixo do limite no perfil atual. */
export async function createRecommendedChallenge(
  _prev: JourneyActionState,
  formData: FormData
): Promise<JourneyActionState> {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();
  const recommendationId = field(formData, "recommendation_id", 64) || null;
  let constructo: string | null = null;

  if (recommendationId) {
    const { data: recommendation } = await supabase
      .from("recommendations")
      .select("id, constructo")
      .eq("id", recommendationId)
      .maybeSingle();
    if (!recommendation) return { error: "Recomendação não encontrada." };
    constructo = recommendation.constructo;
  }

  const profileData = await getLatestStudentScores(profile.id);
  constructo ??= profileData.priority;
  if (!constructo) {
    return profileData.application
      ? { success: "Seu perfil está dentro do esperado. Escolha uma meta para manter sua consistência." }
      : { error: "Responda ao questionário antes de receber um desafio personalizado." };
  }

  const { data: existing } = await supabase
    .from("student_challenges")
    .select("id")
    .eq("student_id", profile.id)
    .eq("constructo", constructo)
    .eq("status", "ativa")
    .maybeSingle();
  if (existing) return { success: "Você já tem um desafio ativo para esse construto." };

  const course = profileData.course ?? (await getActiveCourseForStudent(profile.id));
  const template = challengeForConstruct(constructo);
  const due = new Date();
  due.setDate(due.getDate() + 7);
  const { error } = await supabase.from("student_challenges").insert({
    student_id: profile.id,
    course_id: course?.id ?? null,
    recommendation_id: recommendationId,
    constructo,
    titulo: template.titulo,
    instrucoes: template.instrucoes,
    prazo: localDateKey(due),
  });
  if (error) return { error: error.message };

  revalidatePath("/aluno");
  revalidatePath("/aluno/desafios");
  return { success: "Desafio criado para os próximos sete dias." };
}

export async function closeChallenge(
  _prev: JourneyActionState,
  formData: FormData
): Promise<JourneyActionState> {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();
  const challengeId = field(formData, "challenge_id", 64);
  const status = formData.get("status") === "ignorada" ? "ignorada" : "concluida";
  const reflection = field(formData, "reflexao", 1200) || null;
  if (!challengeId) return { error: "Desafio não informado." };
  if (status === "concluida" && !reflection) return { error: "Conte brevemente o que mudou durante o desafio." };

  const { error } = await supabase
    .from("student_challenges")
    .update({ status, reflexao: reflection, completed_at: new Date().toISOString() })
    .eq("id", challengeId)
    .eq("student_id", profile.id)
    .eq("status", "ativa");
  if (error) return { error: error.message };
  revalidatePath("/aluno");
  revalidatePath("/aluno/desafios");
  return { success: status === "concluida" ? "Reflexão registrada. Experimento concluído!" : "Desafio encerrado." };
}

export async function generateWeeklyReview(): Promise<JourneyActionState> {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();
  const course = await getActiveCourseForStudent(profile.id);
  if (!course) return { error: "Você precisa estar matriculado em uma turma para gerar a revisão." };

  const weekStart = weekStartKey();
  const startIso = `${weekStart}T00:00:00-03:00`;
  const [{ data: sessions }, { data: challenges }, { data: goals }, { data: checkins }] = await Promise.all([
    supabase
      .from("study_sessions")
      .select("duracao_real_minutos, conteudo, aprendeu")
      .eq("student_id", profile.id)
      .eq("status", "concluida")
      .gte("completed_at", startIso),
    supabase
      .from("student_challenges")
      .select("titulo, status")
      .eq("student_id", profile.id)
      .gte("created_at", startIso),
    supabase.from("study_goals").select("id, titulo, status").eq("student_id", profile.id),
    supabase.from("goal_checkins").select("goal_id, cumpriu, comentario").gte("created_at", startIso),
  ]);

  const ownGoalIds = new Set((goals ?? []).map((goal) => goal.id));
  const ownCheckins = (checkins ?? []).filter((checkin) => ownGoalIds.has(checkin.goal_id));
  const snapshot = {
    sessoes: sessions?.length ?? 0,
    minutos: (sessions ?? []).reduce((sum, session) => sum + (session.duracao_real_minutos ?? 0), 0),
    metasAtivas: (goals ?? []).filter((goal) => goal.status === "ativa").length,
    checkins: ownCheckins.length,
    checkinsCumpridos: ownCheckins.filter((checkin) => checkin.cumpriu).length,
    desafiosConcluidos: (challenges ?? []).filter((challenge) => challenge.status === "concluida").length,
  };

  try {
    const context = await getLatestStudentScores(profile.id);
    const scoreLine = Object.entries(context.scores)
      .map(([name, value]) => `${name}: ${value.toFixed(1)}`)
      .join(", ");
    const response = await chatWithLlm(
      [
        {
          role: "system",
          content:
            "Você é um orientador de autorregulação. Escreva uma revisão semanal acolhedora em português do Brasil, " +
            "com 3 parágrafos curtos: reconhecer evidências reais, apontar um padrão sem julgar e sugerir um único ajuste " +
            "concreto para a próxima semana. Não invente dados nem use títulos em Markdown.",
        },
        {
          role: "user",
          content: `Dados agregados da semana: ${JSON.stringify(snapshot)}. Escores atuais: ${scoreLine || "sem aplicação"}.`,
        },
      ],
      profile.id
    );

    const summary = response.trim().slice(0, 3000);
    if (!summary) return { error: "O modelo não produziu uma revisão. Tente novamente." };
    const { error } = await supabase.from("weekly_reviews").upsert(
      {
        student_id: profile.id,
        course_id: course.id,
        week_start: weekStart,
        resumo_ia: summary,
        inputs_snapshot: snapshot,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "student_id,course_id,week_start" }
    );
    if (error) return { error: error.message };
    revalidatePath("/aluno");
    return { success: "Revisão semanal gerada com seus registros reais." };
  } catch (error) {
    if (error instanceof LlmNotConfiguredError) return { error: error.message };
    console.error("[weekly-review] falha ao gerar:", error);
    return { error: "Não foi possível gerar a revisão agora. Tente novamente." };
  }
}

export async function saveWeeklyReflection(
  _prev: JourneyActionState,
  formData: FormData
): Promise<JourneyActionState> {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();
  const reviewId = field(formData, "review_id", 64);
  if (!reviewId) return { error: "Revisão não informada." };
  const { error } = await supabase
    .from("weekly_reviews")
    .update({
      funcionou: field(formData, "funcionou", 1200) || null,
      obstaculo: field(formData, "obstaculo", 1200) || null,
      proximo_ajuste: field(formData, "proximo_ajuste", 1200) || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", reviewId)
    .eq("student_id", profile.id);
  if (error) return { error: error.message };
  revalidatePath("/aluno");
  return { success: "Sua reflexão foi salva." };
}

export async function markNotificationRead(formData: FormData): Promise<void> {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();
  const notificationId = field(formData, "notification_id", 64);
  if (notificationId) {
    await supabase
      .from("student_notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", notificationId)
      .eq("student_id", profile.id);
  }
  revalidatePath("/aluno");
}

