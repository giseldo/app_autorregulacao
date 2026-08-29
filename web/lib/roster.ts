import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// Liga um usuário que passou a ser aluno aos dados que o professor já tinha
// criado só por e-mail, antes de existir uma linha em `profiles` para ele:
// a matrícula (course_roster → enrollments) e as recomendações enviadas
// (recommendations.roster_email). Roda no primeiro login
// (app/auth/callback/route.ts) e também quando alguém troca o próprio papel
// para aluno (switchToAluno em app/actions/auth.ts) — nos dois casos é a
// primeira vez que o par (profiles.id, e-mail) passa a existir como aluno.
export async function reconcileStudentByEmail(userId: string, email: string) {
  const admin = createAdminClient();

  const { data: rosterRows } = await admin
    .from("course_roster")
    .select("course_id")
    .eq("email", email);

  if (rosterRows && rosterRows.length > 0) {
    await admin.from("enrollments").upsert(
      rosterRows.map((r) => ({ course_id: r.course_id, student_id: userId })),
      { onConflict: "course_id,student_id", ignoreDuplicates: true }
    );
  }

  await admin
    .from("recommendations")
    .update({ student_id: userId, roster_email: null })
    .eq("roster_email", email)
    .is("student_id", null);

  // Aplicações importadas de planilha (pré/pós do Google Forms) seguem o mesmo
  // padrão: sem isso, quem respondeu fora do app e depois logou não veria o
  // próprio histórico em /aluno/historico (que consulta só por student_id),
  // mesmo com o professor já enxergando o dado por e-mail em getCourseOverview.
  // Zerar roster_email/roster_name mantém a convenção do importador
  // (app/actions/importMslq.ts grava um OU outro, nunca os dois), e a chave de
  // deduplicação da reimportação passa a casar por `s:<student_id>`.
  await admin
    .from("mslq_applications")
    .update({ student_id: userId, roster_email: null, roster_name: null })
    .eq("roster_email", email)
    .is("student_id", null);
}
