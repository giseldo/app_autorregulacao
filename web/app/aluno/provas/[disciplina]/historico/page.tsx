import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  DISCIPLINA_LABEL, DISCIPLINA_ICON, notaSimples, proficienciaSaeb,
  nivelSaeb, corNivel, contarAcertos, type Disciplina,
} from "@/lib/provas";
import { LineChart } from "@/components/charts/LineChart";

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}
function fmtDateFull(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

const NIVEL_BG: Record<string, string> = {
  Insuficiente: "#ef4444",
  Básico:       "#f59e0b",
  Adequado:     "#10b981",
  Avançado:     "#6366f1",
};

export default async function ProvaHistoricoPage({
  params,
  searchParams,
}: {
  params: Promise<{ disciplina: string }>;
  searchParams: Promise<Record<string, string>>;
}) {
  const { disciplina: raw } = await params;
  if (raw !== "matematica" && raw !== "portugues") notFound();
  const disciplina = raw as Disciplina;

  const sp = await searchParams;
  const enviado = sp.enviado === "1";

  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();

  const [{ data: questoes }, { data: aplicacoes }] = await Promise.all([
    supabase.from("prova_questoes").select("*").eq("disciplina", disciplina).order("ordem"),
    supabase
      .from("prova_aplicacoes")
      .select("*")
      .eq("student_id", profile.id)
      .eq("disciplina", disciplina)
      .order("applied_at", { ascending: true }),
  ]);

  if (!aplicacoes || aplicacoes.length === 0) {
    return (
      <>
        <div className="page-header">
          <h2>Histórico — {DISCIPLINA_LABEL[disciplina]} {DISCIPLINA_ICON[disciplina]}</h2>
        </div>
        <div className="empty-state">
          <div className="icon">📊</div>
          <p>
            Você ainda não fez esta prova.{" "}
            <a href={`/aluno/provas/${disciplina}`}>Fazer agora</a>.
          </p>
        </div>
      </>
    );
  }

  const appIds = aplicacoes.map((a) => a.id);
  const { data: todasRespostas } = await supabase
    .from("prova_respostas")
    .select("*")
    .in("application_id", appIds);

  const qs = questoes ?? [];

  type ResultadoApp = {
    aplicacao: typeof aplicacoes[0];
    respostasMap: Record<number, string>;
    acertos: number;
    nota: number;
    proficiencia: number;
    nivel: ReturnType<typeof nivelSaeb>;
  };

  const resultados: ResultadoApp[] = aplicacoes.map((aplicacao) => {
    const respostasMap: Record<number, string> = {};
    for (const r of todasRespostas ?? []) {
      if (r.application_id === aplicacao.id) respostasMap[r.questao_id] = r.resposta;
    }
    const acertos = contarAcertos(qs, respostasMap);
    const nota = notaSimples(acertos, qs.length);
    const proficiencia = proficienciaSaeb(acertos, qs.length, disciplina);
    const nivel = nivelSaeb(proficiencia, disciplina);
    return { aplicacao, respostasMap, acertos, nota, proficiencia, nivel };
  });

  const ultimo = resultados[resultados.length - 1];

  const lineData = {
    labels: resultados.map((r) => fmtDate(r.aplicacao.applied_at)),
    datasets: [
      {
        label: "Nota (0–10)",
        data: resultados.map((r) => r.nota),
        borderColor: "#4F46E5",
        backgroundColor: "rgba(79,70,229,.15)",
        tension: 0.35,
        pointRadius: 5,
        yAxisID: "y",
      },
      {
        label: "Proficiência SAEB",
        data: resultados.map((r) => r.proficiencia),
        borderColor: "#10B981",
        backgroundColor: "rgba(16,185,129,.1)",
        tension: 0.35,
        pointRadius: 5,
        yAxisID: "y1",
      },
    ],
  };

  const lineOptions = {
    scales: {
      y:  { type: "linear" as const, position: "left"  as const, min: 0, max: 10, title: { display: true, text: "Nota (0–10)" } },
      y1: { type: "linear" as const, position: "right" as const, min: disciplina === "matematica" ? 200 : 175, max: 450, title: { display: true, text: "SAEB" }, grid: { drawOnChartArea: false } },
    },
    plugins: { legend: { position: "bottom" as const, labels: { boxWidth: 10, font: { size: 10 } } } },
  };

  return (
    <>
      <div className="page-header">
        <h2>Histórico — {DISCIPLINA_LABEL[disciplina]} {DISCIPLINA_ICON[disciplina]}</h2>
        <p>{resultados.length} aplicação(ões)</p>
      </div>

      {/* Banner de resultado imediato após envio */}
      {enviado && (
        <div className="alert alert-success">
          <span>🎉</span>
          <div>
            Prova enviada! Você acertou <strong>{ultimo.acertos}/{qs.length}</strong> questões →{" "}
            Nota <strong>{ultimo.nota.toFixed(1)}</strong> · Proficiência SAEB{" "}
            <strong>{ultimo.proficiencia}</strong> ({ultimo.nivel}).
          </div>
        </div>
      )}

      {/* Resultado detalhado da última aplicação */}
      <div className="card mb-4">
        <div className="card-header">
          <h3>Resultado mais recente</h3>
          <span className="text-xs text-muted">{fmtDateFull(ultimo.aplicacao.applied_at)}</span>
        </div>
        <div className="card-body">
          <div className="grid-2" style={{ gap: 16, marginBottom: 20 }}>
            <div style={{ textAlign: "center", padding: 16, background: "var(--surface-2, #f8fafc)", borderRadius: 8 }}>
              <div style={{ fontSize: 36, fontWeight: 700, color: "var(--primary)" }}>{ultimo.nota.toFixed(1)}</div>
              <div className="text-xs text-muted">Nota simples (0–10)</div>
              <div className="text-xs text-muted">{ultimo.acertos} de {qs.length} acertos</div>
            </div>
            <div style={{ textAlign: "center", padding: 16, background: "var(--surface-2, #f8fafc)", borderRadius: 8 }}>
              <div style={{ fontSize: 36, fontWeight: 700, color: NIVEL_BG[ultimo.nivel] ?? "var(--primary)" }}>{ultimo.proficiencia}</div>
              <div className="text-xs text-muted">Proficiência SAEB</div>
              <span className={`mini-badge score-badge ${corNivel(ultimo.nivel)}`}>{ultimo.nivel}</span>
            </div>
          </div>

          {/* Gabarito detalhado da última aplicação */}
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border)" }}>
                  <th style={{ padding: "6px 8px", textAlign: "left", fontWeight: 600 }}>Nº</th>
                  <th style={{ padding: "6px 8px", textAlign: "left", fontWeight: 600 }}>Enunciado</th>
                  <th style={{ padding: "6px 8px", textAlign: "center", fontWeight: 600 }}>Gabarito</th>
                  <th style={{ padding: "6px 8px", textAlign: "center", fontWeight: 600 }}>Sua resposta</th>
                  <th style={{ padding: "6px 8px", textAlign: "center", fontWeight: 600 }}>Resultado</th>
                </tr>
              </thead>
              <tbody>
                {qs.map((q, i) => {
                  const resp = ultimo.respostasMap[q.id];
                  const acertou = resp === q.correta;
                  return (
                    <tr key={q.id} style={{ borderBottom: "1px solid var(--border-light, #f1f5f9)" }}>
                      <td style={{ padding: "6px 8px", color: "var(--text-muted)" }}>{i + 1}</td>
                      <td style={{ padding: "6px 8px", maxWidth: 360, wordBreak: "break-word" }}>{q.enunciado}</td>
                      <td style={{ padding: "6px 8px", textAlign: "center", fontWeight: 700, color: "#10b981" }}>{q.correta}</td>
                      <td style={{ padding: "6px 8px", textAlign: "center", fontWeight: 700, color: acertou ? "#10b981" : "#ef4444" }}>{resp ?? "—"}</td>
                      <td style={{ padding: "6px 8px", textAlign: "center" }}>{acertou ? "✅" : "❌"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Evolução ao longo do tempo */}
      {resultados.length > 1 && (
        <div className="card mb-4">
          <div className="card-header"><h3>Evolução</h3></div>
          <div className="card-body">
            <div className="chart-container">
              <LineChart data={lineData} options={lineOptions} />
            </div>
          </div>
        </div>
      )}

      {/* Lista de todas as aplicações */}
      <div className="card">
        <div className="card-header">
          <h3>Todas as tentativas</h3>
        </div>
        <div className="card-body">
          {[...resultados].reverse().map(({ aplicacao, acertos, nota, proficiencia, nivel }) => (
            <div key={aplicacao.id} className="history-item">
              <div className="history-date">{fmtDateFull(aplicacao.applied_at)}</div>
              <div className="history-constructs">
                <span className="mini-badge score-badge score-high">
                  📝 {acertos}/{qs.length} acertos
                </span>
                <span className="mini-badge score-badge score-high">
                  Nota: {nota.toFixed(1)}
                </span>
                <span className={`mini-badge score-badge ${corNivel(nivel)}`}>
                  SAEB: {proficiencia} · {nivel}
                </span>
              </div>
              {aplicacao.label && <div className="text-xs text-muted">{aplicacao.label}</div>}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
