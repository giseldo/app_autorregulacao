import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { ALL_CONSTRUCTS, scoreConstructs } from "@/lib/mslq";

/** Mínimo de colegas respondentes para exibir a média. Abaixo disso a "média
 * da turma" identificaria pessoas — com um colega só, ela É a nota dele. */
const MIN_COLEGAS = 3;

export interface ClassAverages {
  /** Quantos colegas (sem contar o próprio aluno) entraram na média. */
  n: number;
  /** Média por construto entre os colegas. */
  scores: Record<string, number>;
}

/**
 * Média da turma por construto, para o aluno se comparar no próprio histórico,
 * usando a aplicação mais recente de cada colega.
 *
 * Precisa do service role: a RLS de mslq_applications deixa o aluno ler só as
 * próprias respostas, e é isso mesmo que se quer — daqui só sai número
 * agregado, nunca linha de colega. Devolve null quando não há colegas
 * suficientes para o agregado ser anônimo.
 */
export async function getClassAverages(
  courseId: string,
  selfStudentId: string
): Promise<ClassAverages | null> {
  const admin = createAdminClient();

  const [{ data: enrollments }, { data: questions }] = await Promise.all([
    admin.from("enrollments").select("student_id").eq("course_id", courseId),
    admin.from("mslq_questions").select("*"),
  ]);

  const colegas = (enrollments ?? []).map((e) => e.student_id).filter((id) => id !== selfStudentId);
  if (colegas.length < MIN_COLEGAS) return null;

  const { data: applications } = await admin
    .from("mslq_applications")
    .select("id, student_id, applied_at")
    .in("student_id", colegas)
    .order("applied_at", { ascending: true });

  // Uma aplicação por colega: a mais recente (a lista vem em ordem crescente,
  // então a última sobrescreve as anteriores).
  const latestByStudent = new Map<string, string>();
  for (const a of applications ?? []) {
    if (a.student_id) latestByStudent.set(a.student_id, a.id);
  }
  const appIds = [...latestByStudent.values()];
  if (appIds.length < MIN_COLEGAS) return null;

  const { data: answers } = await admin
    .from("mslq_answers")
    .select("application_id, id_questao, valor")
    .in("application_id", appIds);

  const byApplication = new Map<string, Record<string, number>>();
  for (const a of answers ?? []) {
    const row = byApplication.get(a.application_id) ?? {};
    row[a.id_questao] = a.valor;
    byApplication.set(a.application_id, row);
  }

  const totals: Record<string, { soma: number; n: number }> = {};
  for (const respostas of byApplication.values()) {
    const scores = scoreConstructs(questions ?? [], respostas);
    for (const c of ALL_CONSTRUCTS) {
      const v = scores[c.constructo];
      if (v == null) continue;
      const bucket = (totals[c.constructo] ??= { soma: 0, n: 0 });
      bucket.soma += v;
      bucket.n += 1;
    }
  }

  const scores: Record<string, number> = {};
  for (const [constructo, { soma, n }] of Object.entries(totals)) {
    if (n > 0) scores[constructo] = soma / n;
  }

  return { n: byApplication.size, scores };
}
