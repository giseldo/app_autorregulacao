import "server-only";
import { createClient } from "@/lib/supabase/server";
import { ALL_CONSTRUCTS, scoreConstructs } from "@/lib/mslq";

const MAX_RECOMENDACOES = 3;

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

// Monta o bloco de contexto do PRÓPRIO aluno que vai junto do system prompt do
// chatbot: escores da última aplicação, quais construtos estão abaixo do limite
// da turma e as últimas sugestões recebidas. Sem isso o chatbot responde como
// um assistente genérico, sem saber com quem está falando.
//
// Usa o client com cookie de sessão de propósito (não o service role): a RLS já
// garante que só vem o dado do próprio aluno.
export async function buildStudentContext(studentId: string): Promise<string> {
  const supabase = await createClient();

  const [{ data: application }, { data: questions }, { data: enrollment }, { data: recs }] = await Promise.all([
    supabase
      .from("mslq_applications")
      .select("*")
      .eq("student_id", studentId)
      .order("applied_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("mslq_questions").select("*"),
    supabase
      .from("enrollments")
      .select("courses(limite)")
      .eq("student_id", studentId)
      .limit(1)
      .maybeSingle(),
    supabase
      .from("recommendations")
      .select("title, constructo, created_at")
      .eq("student_id", studentId)
      .order("created_at", { ascending: false })
      .limit(MAX_RECOMENDACOES),
  ]);

  const limite = (enrollment as unknown as { courses: { limite: number } | null } | null)?.courses?.limite ?? 4;

  if (!application) {
    return (
      "DADOS DESTE ALUNO: ele ainda não respondeu o questionário de autorregulação, " +
      "então não há escores para comentar. Se ele perguntar sobre o próprio perfil, " +
      'convide-o a responder em "Responder Questionário" — não invente resultados.'
    );
  }

  const { data: answers } = await supabase
    .from("mslq_answers")
    .select("*")
    .eq("application_id", application.id);

  const answersMap: Record<string, number> = {};
  for (const a of answers ?? []) answersMap[a.id_questao] = a.valor;
  const scores = scoreConstructs(questions ?? [], answersMap);

  const linhas = ALL_CONSTRUCTS.map((c) => {
    const v = scores[c.constructo];
    if (v == null) return null;
    return `- ${c.label}: ${v.toFixed(1)} de 7 (${v < limite ? "ABAIXO do limite da turma" : "ok"})`;
  }).filter(Boolean);

  const baixos = ALL_CONSTRUCTS.map((c) => ({ label: c.label, v: scores[c.constructo] }))
    .filter((s): s is { label: string; v: number } => s.v != null && s.v < limite)
    .sort((a, b) => a.v - b.v)
    .map((s) => s.label);

  const sugestoes = (recs ?? []).map(
    (r) => `- "${r.title}"${r.constructo ? ` (construto: ${r.constructo})` : ""} em ${fmtDate(r.created_at)}`
  );

  return [
    "DADOS DESTE ALUNO (reais, do banco do app — use para personalizar a resposta e NÃO invente outros números):",
    `Última aplicação do questionário: ${fmtDate(application.applied_at)}. Limite definido pela turma: ${limite}.`,
    ...linhas,
    baixos.length
      ? `Prioridade de apoio (do mais baixo para o menos baixo): ${baixos.join(", ")}.`
      : "Nenhum construto está abaixo do limite da turma no momento.",
    sugestoes.length ? "Sugestões que ele já recebeu do professor:" : "Ele ainda não recebeu sugestões do professor.",
    ...sugestoes,
    "Ao dar conselhos, comece pelos construtos mais baixos e proponha ações concretas para a semana.",
  ].join("\n");
}
