import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { RecommendationEvaluationForm } from "@/components/RecommendationEvaluationForm";
import { RequestTipButton } from "@/components/RequestTipButton";
import { listCoursesForStudent } from "@/lib/studentData";
import { CreateChallengeButton } from "@/components/ChallengeForms";
import { formatRecommendationText } from "@/lib/recommendationText";

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

const TAG_MOTIVACAO = new Set(["Motivação", "Autocontrole Emocional"]);

function tagClassFor(constructo: string | null) {
  if (!constructo) return "tag-geral";
  if (TAG_MOTIVACAO.has(constructo)) return "tag-motivacao";
  return "tag-estrategia";
}

export default async function SugestoesPage() {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();

  // A caixa de recomendações mostra as de TODAS as turmas de propósito: é um
  // inbox, e esconder atrás do seletor de turma faria o aluno perder recomendação
  // sem saber. Quando ele está em mais de uma turma, cada card ganha a
  // etiqueta da turma para não virar salada.
  const [{ data: recs }, courses] = await Promise.all([
    supabase.from("recommendations").select("*").order("created_at", { ascending: false }),
    listCoursesForStudent(profile.id),
  ]);

  const list = recs ?? [];
  const nomePorTurma = new Map(courses.map((c) => [c.id, c.name]));
  const mostrarTurma = courses.length > 1;

  // marca como lidas ao abrir a página (mesmo comportamento do protótipo estático)
  if (list.length > 0) {
    await supabase.from("recommendation_reads").upsert(
      list.map((r) => ({ recommendation_id: r.id, student_id: profile.id })),
      { onConflict: "recommendation_id,student_id", ignoreDuplicates: true }
    );
  }

  const { data: evaluations } = await supabase
    .from("recommendation_evaluations")
    .select("recommendation_id")
    .eq("student_id", profile.id);
  const evaluatedIds = new Set((evaluations ?? []).map((e) => e.recommendation_id));

  return (
    <>
      <div className="page-header">
        <h2>Recomendações Recebidas 💡</h2>
        <p>Estratégias personalizadas de autorregulação da aprendizagem enviadas pelo professor.</p>
      </div>

      <RequestTipButton />

      {list.length === 0 ? (
        <div className="empty-state">
          <div className="icon">💌</div>
          <p>Nenhuma recomendação ainda. Responda o questionário para que o professor possa acompanhar seu perfil.</p>
        </div>
      ) : (
        list.map((r) => (
          <div key={r.id} className="rec-card">
            <div className="rec-header">
              <span className={`rec-tag ${tagClassFor(r.constructo)}`}>{r.constructo ?? "Geral"}</span>
              <span className="rec-date">
                {mostrarTurma && nomePorTurma.has(r.course_id) && (
                  <span className="text-xs text-muted">🏫 {nomePorTurma.get(r.course_id)} · </span>
                )}
                {fmtDate(r.created_at)}
              </span>
            </div>
            <div className="rec-title">{r.title}</div>
            <div className="rec-content">
              <div className="rec-content-label">
                <span aria-hidden="true">✨</span>
                Sua recomendação de autorregulação
              </div>
              <div className="rec-content-text">{formatRecommendationText(r.content)}</div>
            </div>
            <div className="flex gap-2 mt-3">
              {r.student_id === null && <span className="text-xs text-muted">📢 Enviado para toda a turma</span>}
              {r.auto && <span className="text-xs text-muted">🤖 Recomendação automática</span>}
            </div>
            {r.constructo && (
              <div className="mt-3">
                <CreateChallengeButton recommendationId={r.id} />
              </div>
            )}
            {evaluatedIds.has(r.id) ? (
              <div className="text-xs text-muted mt-3" style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
                ✅ Você já avaliou esta recomendação. Obrigado pelo feedback!
              </div>
            ) : (
              <RecommendationEvaluationForm recommendationId={r.id} />
            )}
          </div>
        ))
      )}
    </>
  );
}
