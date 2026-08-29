import "server-only";
import { createClient } from "@/lib/supabase/server";
import { ALL_CONSTRUCTS, scoreConstructs } from "@/lib/mslq";
import { getActiveCourseForStudent } from "@/lib/studentData";
import type { GoalCheckin } from "@/lib/supabase/types";

const MAX_RECOMENDACOES = 3;

type SupabaseServer = Awaited<ReturnType<typeof createClient>>;

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** Resumo das metas ativas para o contexto: título, prazo e aderência real
 * (check-ins cumpridos / registrados) — é o que diz se a recomendação virou
 * ação ou só ficou no papel. */
async function resumoMetasAtivas(supabase: SupabaseServer, studentId: string): Promise<string[]> {
  const { data: metas } = await supabase
    .from("study_goals")
    .select("id, titulo, prazo")
    .eq("student_id", studentId)
    .eq("status", "ativa");

  if (!metas || metas.length === 0) return ["Ele NÃO tem nenhuma meta de estudo ativa — sugerir criar uma pequena pode ser o próximo passo."];

  const { data: checkins } = await supabase
    .from("goal_checkins")
    .select("*")
    .in(
      "goal_id",
      metas.map((g) => g.id)
    )
    .order("created_at", { ascending: false });

  return metas.map((g) => {
    const doGoal = (checkins ?? []).filter((c): c is GoalCheckin => c.goal_id === g.id);
    if (doGoal.length === 0) {
      return `- Meta ativa sem nenhum registro ainda: "${g.titulo}"${g.prazo ? ` (prazo ${fmtDate(g.prazo)})` : ""}.`;
    }
    const aderencia = Math.round((doGoal.filter((c) => c.cumpriu).length / doGoal.length) * 100);
    const ultimo = doGoal[0];
    return `- Meta ativa: "${g.titulo}"${g.prazo ? ` (prazo ${fmtDate(g.prazo)})` : ""} — ${doGoal.length} registro(s), cumpriu ${aderencia}%, último em ${fmtDate(ultimo.created_at)}${ultimo.comentario ? `: "${ultimo.comentario}"` : ""}.`;
  });
}

// Monta o bloco de contexto do PRÓPRIO aluno que vai junto do system prompt do
// chatbot: escores da última aplicação, quais construtos estão abaixo do limite
// da turma, as últimas recomendações recebidas (e quais ele ainda não avaliou),
// além das metas ativas com aderência. Sem isso o chatbot responde como um
// assistente genérico, sem saber com quem está falando.
//
// Usa o client com cookie de sessão de propósito (não o service role): a RLS já
// garante que só vem o dado do próprio aluno.
export async function buildStudentContext(studentId: string): Promise<string> {
  const supabase = await createClient();

  const [{ data: application }, { data: questions }, course, { data: recs }, { data: avaliacoes }, metas] =
    await Promise.all([
      supabase
        .from("mslq_applications")
        .select("*")
        .eq("student_id", studentId)
        .order("applied_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase.from("mslq_questions").select("*"),
      getActiveCourseForStudent(studentId),
      supabase
        .from("recommendations")
        .select("id, title, constructo, created_at")
        .eq("student_id", studentId)
        .order("created_at", { ascending: false })
        .limit(MAX_RECOMENDACOES),
      supabase.from("recommendation_evaluations").select("recommendation_id").eq("student_id", studentId),
      resumoMetasAtivas(supabase, studentId),
    ]);

  const limite = course?.limite ?? 4;
  const avaliados = new Set((avaliacoes ?? []).map((a) => a.recommendation_id));

  const blocoMetas = [
    "Metas de estudo dele (dado real — use para falar de acompanhamento e hábitos):",
    ...metas,
  ].join("\n");

  if (!application) {
    return (
      "DADOS DESTE ALUNO: ele ainda não respondeu o questionário de autorregulação, " +
      "então não há escores para comentar. Se ele perguntar sobre o próprio perfil, " +
      'convide-o a responder em "Responder Questionário" — não invente resultados.\n' +
      blocoMetas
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

  const sugestoes = (recs ?? []).map((r) =>
    `- "${r.title}"${r.constructo ? ` (construto: ${r.constructo})` : ""} em ${fmtDate(r.created_at)}${
      avaliados.has(r.id) ? "" : " — ele ainda NÃO avaliou esta recomendação; lembrar com leveza ajuda a pesquisa."
    }`
  );

  return [
    "DADOS DESTE ALUNO (reais, do banco do app — use para personalizar a resposta e NÃO invente outros números):",
    `Última aplicação do questionário: ${fmtDate(application.applied_at)}. Limite definido pela turma: ${limite}.`,
    ...linhas,
    baixos.length
      ? `Prioridade de apoio (do mais baixo para o menos baixo): ${baixos.join(", ")}.`
      : "Nenhum construto está abaixo do limite da turma no momento.",
    blocoMetas,
    sugestoes.length
      ? "Recomendações que ele já recebeu do professor:"
      : "Ele ainda não recebeu recomendações do professor.",
    ...sugestoes,
    "Ao dar conselhos, comece pelos construtos mais baixos e proponha ações concretas para a semana.",
  ].join("\n");
}
