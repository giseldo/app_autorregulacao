"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { getActiveCourseForStudent } from "@/lib/studentData";
import type { Disciplina } from "@/lib/provas";

export type ProvaFormState = { error?: string } | undefined;

export async function submitProva(
  _prevState: ProvaFormState,
  formData: FormData
): Promise<ProvaFormState> {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();

  const disciplina = formData.get("disciplina") as Disciplina;
  if (disciplina !== "matematica" && disciplina !== "portugues") {
    return { error: "Disciplina inválida." };
  }

  const label = ((formData.get("label") as string) || "").trim() || null;

  const { data: questoes, error: questoesError } = await supabase
    .from("prova_questoes")
    .select("id")
    .eq("disciplina", disciplina);

  if (questoesError || !questoes || questoes.length === 0) {
    return { error: "Não foi possível carregar as questões. Tente novamente." };
  }

  const respostas: { questao_id: number; resposta: string }[] = [];
  for (const q of questoes) {
    const raw = formData.get(`q_${q.id}`) as string | null;
    if (!raw || !["A", "B", "C", "D"].includes(raw)) {
      return { error: "Responda todas as questões antes de enviar." };
    }
    respostas.push({ questao_id: q.id, resposta: raw });
  }

  const course = await getActiveCourseForStudent(profile.id);

  const { data: application, error: appError } = await supabase
    .from("prova_aplicacoes")
    .insert({ student_id: profile.id, course_id: course?.id ?? null, disciplina, label })
    .select("id")
    .single();

  if (appError || !application) {
    return { error: appError?.message ?? "Falha ao salvar. Tente novamente." };
  }

  const { error: respostasError } = await supabase
    .from("prova_respostas")
    .insert(respostas.map((r) => ({ application_id: application.id, ...r })));

  if (respostasError) {
    return { error: respostasError.message };
  }

  redirect(`/aluno/provas/${disciplina}/historico?enviado=1`);
}
