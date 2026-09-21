import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ALL_CONSTRUCTS, scoreConstructs } from "@/lib/inteligencias";
import { LineChart } from "@/components/charts/LineChart";
import { RadarChart } from "@/components/charts/RadarChart";

const PALETTE = [
  "#F59E0B", "#0EA5E9", "#8B5CF6", "#10B981", "#EF4444", "#EC4899", "#14B8A6", "#F97316",
];

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}
function fmtDateFull(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export default async function InteligenciasHistoricoPage() {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();

  const [{ data: questions }, { data: applications }] = await Promise.all([
    supabase.from("im_questions").select("*"),
    supabase
      .from("im_applications")
      .select("*")
      .eq("student_id", profile.id)
      .order("applied_at", { ascending: true }),
  ]);

  if (!applications || applications.length === 0) {
    return (
      <>
        <div className="page-header">
          <h2>Histórico de Inteligências Múltiplas 🌟</h2>
          <p>Acompanhe sua evolução nas oito inteligências de Gardner.</p>
        </div>
        <div className="empty-state">
          <div className="icon">📊</div>
          <p>
            Você ainda não respondeu o questionário de Inteligências Múltiplas.{" "}
            <a href="/aluno/inteligencias">Responder agora</a>.
          </p>
        </div>
      </>
    );
  }

  const appIds = applications.map((a) => a.id);
  const { data: allAnswers } = await supabase
    .from("im_answers")
    .select("*")
    .in("application_id", appIds);

  const scoresByApplication = applications.map((application) => {
    const answersMap: Record<string, number> = {};
    for (const a of allAnswers ?? []) {
      if (a.application_id === application.id) answersMap[a.id_questao] = a.valor;
    }
    return { application, scores: scoreConstructs(questions ?? [], answersMap) };
  });

  const last = scoresByApplication[scoresByApplication.length - 1];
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
        backgroundColor: "rgba(16,185,129,.18)",
        borderColor: "#10B981",
        pointBackgroundColor: "#10B981",
      },
    ],
  };

  const lineOptions = {
    scales: { y: { min: 1, max: 5, ticks: { stepSize: 1 } } },
    plugins: { legend: { position: "bottom" as const, labels: { boxWidth: 10, font: { size: 10 } } } },
  };
  const radarOptions = {
    scales: { r: { min: 1, max: 5, ticks: { stepSize: 1, font: { size: 10 } } } },
    plugins: { legend: { display: false } },
  };

  return (
    <>
      <div className="page-header">
        <h2>Histórico de Inteligências Múltiplas 🌟</h2>
        <p>Acompanhe sua evolução nas oito inteligências de Howard Gardner.</p>
      </div>

      <div className="grid-2 mb-4">
        <div className="card">
          <div className="card-header">
            <h3>Perfil Atual</h3>
          </div>
          <div className="card-body">
            <div className="chart-container">
              <RadarChart data={radarData} options={radarOptions} />
            </div>
            <p className="text-xs text-muted mt-3">
              Escala de 1 a 5. Não há inteligência &quot;melhor&quot; — o perfil mostra onde você tem
              mais afinidade natural.
            </p>
          </div>
        </div>
        <div className="card">
          <div className="card-header">
            <h3>Evolução por Inteligência</h3>
          </div>
          <div className="card-body">
            <div className="chart-container">
              <LineChart data={lineData} options={lineOptions} />
            </div>
          </div>
        </div>
      </div>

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
                  return (
                    <span key={c.constructo} className="mini-badge score-badge score-high">
                      {c.icon} {v.toFixed(1)}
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
