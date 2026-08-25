import type { ProfileInsight } from "@/lib/profileInsights";

function trendLabel(insight: ProfileInsight) {
  if (insight.trend === "primeira_medicao") return "primeira medição";
  if (insight.trend === "estavel") return "estável";
  const sign = insight.delta != null && insight.delta > 0 ? "+" : "";
  return `${insight.trend === "subiu" ? "melhorou" : "recuou"} ${sign}${insight.delta?.toFixed(1)}`;
}

export function ProfileInsights({ insights }: { insights: ProfileInsight[] }) {
  const priorities = insights.filter((insight) => insight.status === "prioridade");
  const strengths = insights.filter((insight) => insight.status === "ponto_forte");
  return (
    <section className="card mb-4 profile-insights">
      <div className="card-header">
        <div>
          <h3>Entenda meu perfil</h3>
          <p className="text-xs text-muted mt-1">O escore não é um rótulo: ele indica onde manter e onde experimentar novas estratégias.</p>
        </div>
      </div>
      <div className="card-body">
        <div className="profile-summary-row">
          <div><strong>{strengths.length}</strong><span>pontos fortes atuais</span></div>
          <div><strong>{priorities.length}</strong><span>prioridades de desenvolvimento</span></div>
        </div>
        <div className="profile-insight-grid">
          {insights.map((insight) => (
            <article key={insight.constructo} className={`profile-insight-card is-${insight.status}`}>
              <div className="profile-insight-top">
                <span className="profile-insight-icon">{insight.icon}</span>
                <div><h4>{insight.label}</h4><span>{insight.score.toFixed(1)} de 7 · {trendLabel(insight)}</span></div>
                <span className="profile-insight-status">{insight.status === "ponto_forte" ? "Ponto forte" : "Prioridade"}</span>
              </div>
              <p>{insight.explanation}</p>
              <div className="profile-action"><strong>Próxima ação:</strong> {insight.action}</div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

