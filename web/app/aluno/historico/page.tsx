import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ALL_CONSTRUCTS, scoreConstructs, statusFor } from "@/lib/mslq";
import { LineChart } from "@/components/charts/LineChart";
import { RadarChart } from "@/components/charts/RadarChart";
import { ApplicationsComparison, type ScoredApplication } from "@/components/ApplicationsComparison";
import { PrePosComparison } from "@/components/PrePosComparison";
import { getClassAverages } from "@/lib/classAverages";
import { getActiveCourseForStudent } from "@/lib/studentData";
import { buildProfileInsights } from "@/lib/profileInsights";
import { ProfileInsights } from "@/components/ProfileInsights";

const PALETTE = [
  "#F59E0B", "#0EA5E9", "#8B5CF6", "#10B981", "#EF4444", "#EC4899", "#14B8A6",
  "#F97316", "#3B82F6", "#84CC16", "#A855F7", "#06B6D4", "#F43F5E",
];

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}
function fmtDateFull(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export default async function HistoricoPage() {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();

  const [{ data: questions }, { data: applications }, course] = await Promise.all([
    supabase.from("mslq_questions").select("*"),
    supabase
      .from("mslq_applications")
      .select("*")
      .eq("student_id", profile.id)
      .order("applied_at", { ascending: true }),
    getActiveCourseForStudent(profile.id),
  ]);

  // O histórico mostra TODAS as aplicações do aluno (é a trajetória dele, não
  // de uma turma); já o limite de referência e a média dos colegas vêm da
  // turma ativa, porque essas duas coisas são por turma.
  const limite = course?.limite ?? 4;
  const courseId = course?.id ?? null;

  if (!applications || applications.length === 0) {
    return (
      <>
        <div className="page-header">
          <h2>Histórico — Autorregulação 📈</h2>
          <p>Acompanhe sua evolução nos construtos de motivação e estratégias de aprendizagem.</p>
        </div>
        <div className="empty-state">
          <div className="icon">📊</div>
          <p>Você ainda não respondeu o questionário. Vá em &quot;Responder Questionário&quot; para começar.</p>
        </div>
      </>
    );
  }

  const appIds = applications.map((a) => a.id);
  const { data: allAnswers } = await supabase.from("mslq_answers").select("*").in("application_id", appIds);

  const scoresByApplication: ScoredApplication[] = applications.map((application) => {
    const answersMap: Record<string, number> = {};
    for (const a of allAnswers ?? []) {
      if (a.application_id === application.id) answersMap[a.id_questao] = a.valor;
    }
    return { application, scores: scoreConstructs(questions ?? [], answersMap) };
  });

  const last = scoresByApplication[scoresByApplication.length - 1];
  const previous = scoresByApplication.length > 1 ? scoresByApplication[scoresByApplication.length - 2] : null;
  // Média dos colegas para o aluno se situar; null quando a turma é pequena
  // demais para o número ser anônimo (ver MIN_COLEGAS em lib/classAverages.ts).
  const turma = courseId ? await getClassAverages(courseId, profile.id) : null;
  const labels = scoresByApplication.map((s) => fmtDate(s.application.applied_at));

  const lineData = {
    labels,
    datasets: ALL_CONSTRUCTS.map((c, i) => ({
      label: c.label,
      data: scoresByApplication.map((s) => Number((s.scores[c.constructo] ?? 0).toFixed(2))),
      borderColor: PALETTE[i % PALETTE.length],
      backgroundColor: PALETTE[i % PALETTE.length] + "22",
      tension: 0.35,
      pointRadius: 4,
    })),
  };

  const radarData = {
    labels: ALL_CONSTRUCTS.map((c) => c.label),
    datasets: [
      {
        label: "Você",
        data: ALL_CONSTRUCTS.map((c) => Number((last.scores[c.constructo] ?? 0).toFixed(2))),
        backgroundColor: "rgba(79,70,229,.18)",
        borderColor: "#4F46E5",
        pointBackgroundColor: "#4F46E5",
      },
      ...(turma
        ? [
            {
              label: `Média dos colegas (n=${turma.n})`,
              data: ALL_CONSTRUCTS.map((c) => Number((turma.scores[c.constructo] ?? 0).toFixed(2))),
              backgroundColor: "rgba(148,163,184,.12)",
              borderColor: "#94A3B8",
              borderDash: [5, 4],
              pointBackgroundColor: "#94A3B8",
            },
          ]
        : []),
    ],
  };

  const lineOptions = {
    scales: { y: { min: 1, max: 7, ticks: { stepSize: 1 } } },
    plugins: { legend: { position: "bottom" as const, labels: { boxWidth: 10, font: { size: 10 } } } },
  };
  const radarOptions = {
    scales: { r: { min: 1, max: 7, ticks: { stepSize: 1, font: { size: 10 } } } },
    plugins: {
      legend: { display: turma != null, position: "bottom" as const, labels: { boxWidth: 10, font: { size: 10 } } },
    },
  };

  return (
    <>
      <div className="page-header">
        <h2>Histórico — Autorregulação 📈</h2>
        <p>Acompanhe sua evolução no perfil de autorregulação da aprendizagem.</p>
      </div>

      <PrePosComparison applications={scoresByApplication} />

      <ProfileInsights insights={buildProfileInsights(last.scores, previous?.scores ?? null, limite)} />

      <div className="grid-2 mb-4">
        <div className="card">
          <div className="card-header">
            <h3>Perfil Atual</h3>
            {turma && <span className="text-xs text-muted">comparado com a média da turma</span>}
          </div>
          <div className="card-body">
            <div className="chart-container">
              <RadarChart data={radarData} options={radarOptions} />
            </div>
            {turma ? (
              <p className="text-xs text-muted mt-3">
                A linha tracejada é a média de {turma.n} colega(s) da sua turma, sempre considerando a resposta
                mais recente de cada um. Ninguém vê a sua resposta individual, e você também não vê a de
                ninguém — só a média.
              </p>
            ) : (
              <p className="text-xs text-muted mt-3">
                Assim que mais colegas da sua turma responderem, aparece aqui a média deles para você comparar.
              </p>
            )}
          </div>
        </div>
        <div className="card">
          <div className="card-header">
            <h3>Evolução por Construto</h3>
          </div>
          <div className="card-body">
            <div className="chart-container">
              <LineChart data={lineData} options={lineOptions} />
            </div>
          </div>
        </div>
      </div>

      <ApplicationsComparison studentId={profile.id} scoresByApplication={scoresByApplication} />

      <div className="card">
        <div className="card-header">
          <h3>Registros Anteriores</h3>
          <span className="text-xs text-muted">{applications.length} aplicação(ões)</span>
        </div>
        <div className="card-body">
          {[...scoresByApplication].reverse().map(({ application, scores }) => (
            <div key={application.id} className="history-item">
              <div className="history-date">{fmtDateFull(application.applied_at)}</div>
              <div className="history-constructs">
                {ALL_CONSTRUCTS.map((c) => {
                  const v = scores[c.constructo];
                  if (v == null) return null;
                  const status = statusFor(v, limite, c.invertido);
                  const cls = status === "high" ? "score-high" : "score-low";
                  return (
                    <span key={c.constructo} className={`mini-badge score-badge ${cls}`}>
                      {c.icon}
                      {v.toFixed(1)}
                    </span>
                  );
                })}
              </div>
              {application.label && <div className="text-xs text-muted">{application.label}</div>}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
