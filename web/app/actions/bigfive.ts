"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { getActiveCourseForStudent } from "@/lib/studentData";

export type BigFiveFormState = { error?: string } | undefined;

export async function submitBigFiveApplication(
  _prevState: BigFiveFormState,
  formData: FormData
): Promise<BigFiveFormState> {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();

  const label = ((formData.get("label") as string) || "").trim() || null;

  const { data: questions, error: questionsError } = await supabase
    .from("bigfive_questions")
    .select("id_questao");

  if (questionsError || !questions || questions.length === 0) {
    return { error: "Não foi possível carregar as questões. Tente novamente." };
  }

  const answers: { id_questao: string; valor: number }[] = [];
  for (const q of questions) {
    const raw = formData.get(`bf_${q.id_questao}`);
    const valor = raw ? Number(raw) : NaN;
    if (!Number.isFinite(valor) || valor < 1 || valor > 5) {
      return { error: `Responda todas as ${questions.length} perguntas antes de enviar.` };
    }
    answers.push({ id_questao: q.id_questao, valor });
  }

  const course = await getActiveCourseForStudent(profile.id);

  const { data: application, error: appError } = await supabase
    .from("bigfive_applications")
    .insert({ student_id: profile.id, course_id: course?.id ?? null, label })
    .select("id")
    .single();

  if (appError || !application) {
    return { error: appError?.message ?? "Falha ao salvar a aplicação. Tente novamente." };
  }

  const { error: answersError } = await supabase
    .from("bigfive_answers")
    .insert(answers.map((a) => ({ application_id: application.id, ...a })));

  if (answersError) {
    return { error: answersError.message };
  }

  redirect("/aluno/bigfive/historico?enviado=1");
}
