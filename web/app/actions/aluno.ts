"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ACTIVE_STUDENT_COURSE_COOKIE, getActiveCourseForStudent } from "@/lib/studentData";
import { ALL_CONSTRUCTS, scoreConstructs } from "@/lib/mslq";
import { formatRecommendationText } from "@/lib/recommendationText";

/** Troca a turma ativa do aluno (mesmo mecanismo de switchActiveCourse do
 * professor). Só aceita turma em que ele esteja de fato matriculado. */
export async function switchActiveStudentCourse(formData: FormData): Promise<void> {
  const { profile } = await requireProfile("aluno");
  const courseId = (formData.get("course_id") as string) || "";

  const supabase = await createClient();
  const { data: enrollment } = await supabase
    .from("enrollments")
    .select("course_id")
    .eq("student_id", profile.id)
    .eq("course_id", courseId)
    .maybeSingle();

  if (!enrollment) return;

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_STUDENT_COURSE_COOKIE, courseId, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });

  revalidatePath("/aluno", "layout");
}

export type TipRequestState = { error?: string; success?: string } | undefined;

/** Janela em que a mesma recomendação não é repetida, mesmo se o aluno clicar de novo —
 * o objetivo é puxar uma orientação nova, não encher a caixa. */
const COOLDOWN_DIAS = 3;

/** Recomendação sob demanda: o aluno pede e a recomendação mira o construto mais
 * abaixo do limite na aplicação mais recente dele (mesmo critério de escolha
 * da recomendação automática do cron). Grava direto em recommendations com auto = true
 * — a RLS (migration 0014) garante que só vale linha para ele mesmo, na turma
 * em que está matriculado.
 *
 * Diferente do fluxo do professor, aqui NÃO há publicação no Classroom: o
 * aluno não pode postar como professor, e a recomendação aparece na hora no app. */
export async function requestTip(): Promise<TipRequestState> {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();

  const course = await getActiveCourseForStudent(profile.id);
  if (!course) {
    return { error: "Você precisa estar matriculado em uma turma para pedir uma recomendação." };
  }

  const [{ data: application }, { data: questions }] = await Promise.all([
    supabase
      .from("mslq_applications")
      .select("id")
      .eq("student_id", profile.id)
      .order("applied_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("mslq_questions").select("*"),
  ]);

  if (!application) {
    return {
      error: "Responda o questionário primeiro — a recomendação é escolhida a partir do seu perfil mais recente.",
    };
  }

  const { data: answers } = await supabase.from("mslq_answers").select("*").eq("application_id", application.id);
  const answersMap: Record<string, number> = {};
  for (const a of answers ?? []) answersMap[a.id_questao] = a.valor;
  const scores = scoreConstructs(questions ?? [], answersMap);

  // Mesma regra de lowestConstruct (lib/autoTip.ts): abaixo do limite; no
  // construto invertido (Ansiedade), score ALTO é que indica dificuldade.
  const alvo = ALL_CONSTRUCTS.map((c) => ({ c, v: scores[c.constructo] }))
    .filter((x) => x.v != null)
    .filter((x) => (x.c.invertido ? x.v >= course.limite : x.v < course.limite))
    .sort((a, b) => ((a.c.invertido ? b.v! - a.v! : a.v! - b.v!)))[0];

  if (!alvo) {
    return {
      success:
        "Seu perfil está dentro do esperado em todos os construtos — nenhuma recomendação é necessária agora. Que bom! 🎉",
    };
  }

  // Cooldown por construto: evita cliques repetidos criando cópias.
  const cutoff = new Date(Date.now() - COOLDOWN_DIAS * 24 * 60 * 60 * 1000).toISOString();
  const { data: recentes } = await supabase
    .from("recommendations")
    .select("constructo")
    .eq("student_id", profile.id)
    .eq("course_id", course.id)
    .eq("auto", true)
    .gte("created_at", cutoff);
  if ((recentes ?? []).some((r) => r.constructo === alvo.c.constructo)) {
    return {
      success: `Você já recebeu uma recomendação sobre ${alvo.c.label} nos últimos ${COOLDOWN_DIAS} dias. Dê uma chance a ela — e transforme em meta!`,
    };
  }

  const { data: tc } = await supabase
    .from("recommendation_template_constructs")
    .select("template_id")
    .eq("constructo", alvo.c.constructo)
    .limit(1)
    .maybeSingle();
  const template = tc
    ? (await supabase.from("recommendation_templates").select("*").eq("id", tc.template_id).maybeSingle()).data
    : null;
  if (!template) {
    return { error: "Nenhum modelo de recomendação configurado para esse tema ainda. Avise seu professor." };
  }

  const { error: insertError } = await supabase.from("recommendations").insert({
    teacher_id: course.teacher_id,
    student_id: profile.id,
    roster_email: null,
    course_id: course.id,
    constructo: alvo.c.constructo,
    title: template.titulo,
    content: formatRecommendationText(template.texto),
    auto: true,
  });

  if (insertError) {
    return { error: "Não foi possível registrar a sua recomendação agora. Tente novamente." };
  }

  revalidatePath("/aluno/sugestoes");
  return { success: `Pronto! Uma recomendação sobre ${alvo.c.label} acabou de chegar na sua caixa abaixo. 💌` };
}
