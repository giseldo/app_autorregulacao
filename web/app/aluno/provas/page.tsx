import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  notaSimples, proficienciaSaeb, nivelSaeb, corNivel,
  contarAcertos, DISCIPLINA_LABEL, DISCIPLINA_ICON,
  type Disciplina,
} from "@/lib/provas";
import { LineChart } from "@/components/charts/LineChart";

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

const DISCIPLINAS: Disciplina[] = ["matematica", "portugues"];

const NIVEL_BG: Record<string, string> = {
  Insuficiente: "#ef4444",
  Básico:       "#f59e0b",
  Adequado:     "#10b981",
  Avançado:     "#6366f1",
};

// Limiares visuais para a barra de proficiência SAEB no EM
const SAEB_RANGE = { min: 175, max: 450 };

export default async function ProvasDashboardPage() {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();

  const [{ data: questoes }, { data: aplicacoes }] = await Promise.all([
    supabase.from("prova_questoes").select("*").order("ordem"),
    supabase
      .from("prova_aplicacoes")
      .select("*")
      .eq("student_id", profile.id)
      .order("applied_at", { ascending: true }),
  ]);

  const qs = questoes ?? [];
  const apps = aplicacoes ?? [];
  if (apps.length === 0) {
    return (
      <>
        <div className="page-header">
          <h2>Desempenho nas provas 📊</h2>
          <p>Nota simples e proficiência estimada na escala SAEB — Ensino Médio.</p>
        </div>
        <div className="empty-state">
          <div className="icon">📋</div>
          <p>Você ainda não fez nenhuma prova. Comece por uma das disciplinas abaixo.</p>
        </div>
        <div className="grid-2">
          {DISCIPLINAS.map((d) => (
            <Link key={d} href={`/aluno/provas/${d}`} className="card" style={{ textDecoration: "none", display: "block", padding: 24 }}>
              <div style={{ fontSize: 32 }}>{DISCIPLINA_ICON[d]}</div>
              <div style={{ fontWeight: 600, marginTop: 8 }}>{DISCIPLINA_LABEL[d]}</div>
              <div className="text-xs text-muted">Fazer prova</div>
            </Link>
          ))}
        </div>
      </>
    );
  }

  const appIds = apps.map((a) => a.id);
  const { data: todasRespostas } = await supabase
    .from("prova_respostas")
    .select("*")
    .in("application_id", appIds);

  type Resultado = {
    aplicacao: typeof apps[0];
    acertos: number;
    nota: number;
    proficiencia: number;
    nivel: ReturnType<typeof nivelSaeb>;
  };

  function calcular(app: typeof apps[0]): Resultado {
    const respostasMap: Record<number, string> = {};
    for (const r of todasRespostas ?? []) {
      if (r.application_id === app.id) respostasMap[r.questao_id] = r.resposta;
    }
    const qsDisc = qs.filter((q) => q.disciplina === app.disciplina);
    const acertos = contarAcertos(qsDisc, respostasMap);
    const nota = notaSimples(acertos, qsDisc.length);
    const proficiencia = proficienciaSaeb(acertos, qsDisc.length, app.disciplina as Disciplina);
    const nivel = nivelSaeb(proficiencia, app.disciplina as Disciplina);
    return { aplicacao: app, acertos, nota, proficiencia, nivel };
  }

  const porDisciplina: Record<Disciplina, Resultado[]> = {
    matematica: apps.filter((a) => a.disciplina === "matematica").map(calcular),
    portugues:  apps.filter((a) => a.disciplina === "portugues").map(calcular),
  };

  // Médias gerais (todas as tentativas de cada disciplina)
  function media(arr: Resultado[], campo: "nota" | "proficiencia"): number | null {
    if (arr.length === 0) return null;
    return arr.reduce((s, r) => s + r[campo], 0) / arr.length;
  }

  // Última tentativa de cada disciplina
  const ultimo: Partial<Record<Disciplina, Resultado>> = {};
  for (const d of DISCIPLINAS) {
    const list = porDisciplina[d];
    if (list.length > 0) ultimo[d] = list[list.length - 1];
  }

  // Dados para o gráfico de evolução combinado (2 eixos)
  const allResultados = [...porDisciplina.matematica, ...porDisciplina.portugues]
    .sort((a, b) => new Date(a.aplicacao.applied_at).getTime() - new Date(b.aplicacao.applied_at).getTime());

  const hasHistory = allResultados.length > 1;

  const lineData = hasHistory ? {
    labels: allResultados.map((r) => `${fmtDate(r.aplicacao.applied_at)} ${DISCIPLINA_ICON[r.aplicacao.disciplina as Disciplina]}`),
    datasets: [
      {
        label: "Nota (0–10)",
        data: allResultados.map((r) => r.nota),
        borderColor: "#4F46E5",
        backgroundColor: "rgba(79,70,229,.1)",
        tension: 0.35,
        pointRadius: 5,
        yAxisID: "y",
      },
      {
        label: "Proficiência SAEB",
        data: allResultados.map((r) => r.proficiencia),
        borderColor: "#10B981",
        backgroundColor: "rgba(16,185,129,.1)",
        tension: 0.35,
        pointRadius: 5,
        yAxisID: "y1",
      },
    ],
  } : null;

  const lineOptions = {
    scales: {
      y:  { type: "linear" as const, position: "left"  as const, min: 0, max: 10, title: { display: true, text: "Nota (0–10)" } },
      y1: { type: "linear" as const, position: "right" as const, min: SAEB_RANGE.min, max: SAEB_RANGE.max, title: { display: true, text: "SAEB" }, grid: { drawOnChartArea: false } },
    },
    plugins: { legend: { position: "bottom" as const, labels: { boxWidth: 10, font: { size: 10 } } } },
  };

  return (
    <>
      <div className="page-header">
        <h2>Desempenho nas provas 📊</h2>
        <p>Nota simples e proficiência estimada na escala SAEB — Ensino Médio (3º ano).</p>
      </div>

      {/* Cards de resumo por disciplina */}
      <div className="grid-2 mb-4">
        {DISCIPLINAS.map((d) => {
          const list = porDisciplina[d];
          const ult  = ultimo[d];
          const medNota  = media(list, "nota");
          const medSaeb  = media(list, "proficiencia");
          const nivel    = ult ? ult.nivel : null;
          return (
            <div key={d} className="card">
              <div className="card-header">
                <h3>{DISCIPLINA_ICON[d]} {DISCIPLINA_LABEL[d]}</h3>
                <span className="text-xs text-muted">{list.length} tentativa(s)</span>
              </div>
              <div className="card-body">
                {list.length === 0 ? (
                  <div>
                    <p className="text-sm text-muted mb-3">Nenhuma prova realizada ainda.</p>
                    <Link href={`/aluno/provas/${d}`} className="btn btn-primary btn-sm">
                      Fazer prova
                    </Link>
                  </div>
                ) : (
                  <>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 16 }}>
                      <div style={{ textAlign: "center", padding: 12, background: "var(--surface-2, #f8fafc)", borderRadius: 8 }}>
                        <div style={{ fontSize: 28, fontWeight: 700, color: "var(--primary)" }}>
                          {medNota != null ? medNota.toFixed(1) : "—"}
                        </div>
                        <div className="text-xs text-muted">Média nota (0–10)</div>
                      </div>
                      <div style={{ textAlign: "center", padding: 12, background: "var(--surface-2, #f8fafc)", borderRadius: 8 }}>
                        <div style={{ fontSize: 28, fontWeight: 700, color: nivel ? NIVEL_BG[nivel] : "var(--primary)" }}>
                          {medSaeb != null ? Math.round(medSaeb) : "—"}
                        </div>
                        <div className="text-xs text-muted">Média SAEB</div>
                        {nivel && <span className={`mini-badge score-badge ${corNivel(nivel)}`}>{nivel}</span>}
                      </div>
                    </div>

                    {/* Barra de proficiência SAEB */}
                    {medSaeb != null && (() => {
                      const pct = Math.max(0, Math.min(100, ((medSaeb - SAEB_RANGE.min) / (SAEB_RANGE.max - SAEB_RANGE.min)) * 100));
                      const [t1, t2, t3] = d === "matematica" ? [275, 325, 375] : [300, 350, 400];
                      const p1 = ((t1 - SAEB_RANGE.min) / (SAEB_RANGE.max - SAEB_RANGE.min)) * 100;
                      const p2 = ((t2 - SAEB_RANGE.min) / (SAEB_RANGE.max - SAEB_RANGE.min)) * 100;
                      const p3 = ((t3 - SAEB_RANGE.min) / (SAEB_RANGE.max - SAEB_RANGE.min)) * 100;
                      return (
                        <div style={{ marginBottom: 12 }}>
                          <div className="text-xs text-muted mb-1">Escala SAEB — EM</div>
                          <div style={{ position: "relative", height: 20, borderRadius: 4, overflow: "hidden",
                            background: "linear-gradient(to right, #ef4444 0%, #ef4444 " + p1 + "%, #f59e0b " + p1 + "%, #f59e0b " + p2 + "%, #10b981 " + p2 + "%, #10b981 " + p3 + "%, #6366f1 " + p3 + "%, #6366f1 100%)" }}>
                            <div style={{ position: "absolute", left: `${pct}%`, top: 0, bottom: 0, width: 3, background: "#fff", transform: "translateX(-50%)", boxShadow: "0 0 4px rgba(0,0,0,.4)" }} />
                          </div>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>
                            <span>Insuficiente</span><span>Básico</span><span>Adequado</span><span>Avançado</span>
                          </div>
                        </div>
                      );
                    })()}

                    <div className="flex items-center gap-2" style={{ flexWrap: "wrap" }}>
                      <Link href={`/aluno/provas/${d}`} className="btn btn-primary btn-sm">Refazer</Link>
                      <Link href={`/aluno/provas/${d}/historico`} className="btn btn-secondary btn-sm">Ver histórico</Link>
                    </div>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Tabela comparativa */}
      {(porDisciplina.matematica.length > 0 || porDisciplina.portugues.length > 0) && (
        <div className="card mb-4">
          <div className="card-header"><h3>Comparativo por disciplina</h3></div>
          <div className="card-body" style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border)" }}>
                  <th style={{ padding: "8px 12px", textAlign: "left" }}>Disciplina</th>
                  <th style={{ padding: "8px 12px", textAlign: "center" }}>Tentativas</th>
                  <th style={{ padding: "8px 12px", textAlign: "center" }}>Melhor nota</th>
                  <th style={{ padding: "8px 12px", textAlign: "center" }}>Média nota</th>
                  <th style={{ padding: "8px 12px", textAlign: "center" }}>Melhor SAEB</th>
                  <th style={{ padding: "8px 12px", textAlign: "center" }}>Média SAEB</th>
                  <th style={{ padding: "8px 12px", textAlign: "center" }}>Nível atual</th>
                </tr>
              </thead>
              <tbody>
                {DISCIPLINAS.map((d) => {
                  const list = porDisciplina[d];
                  if (list.length === 0) return null;
                  const ult = ultimo[d]!;
                  const melhorNota = Math.max(...list.map((r) => r.nota));
                  const medN = media(list, "nota")!;
                  const melhorSaeb = Math.max(...list.map((r) => r.proficiencia));
                  const medS = media(list, "proficiencia")!;
                  return (
                    <tr key={d} style={{ borderBottom: "1px solid var(--border-light, #f1f5f9)" }}>
                      <td style={{ padding: "8px 12px", fontWeight: 600 }}>{DISCIPLINA_ICON[d]} {DISCIPLINA_LABEL[d]}</td>
                      <td style={{ padding: "8px 12px", textAlign: "center" }}>{list.length}</td>
                      <td style={{ padding: "8px 12px", textAlign: "center" }}>{melhorNota.toFixed(1)}</td>
                      <td style={{ padding: "8px 12px", textAlign: "center" }}>{medN.toFixed(1)}</td>
                      <td style={{ padding: "8px 12px", textAlign: "center" }}>{melhorSaeb}</td>
                      <td style={{ padding: "8px 12px", textAlign: "center" }}>{Math.round(medS)}</td>
                      <td style={{ padding: "8px 12px", textAlign: "center" }}>
                        <span className={`mini-badge score-badge ${corNivel(ult.nivel)}`}>{ult.nivel}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Gráfico de evolução combinado */}
      {lineData && (
        <div className="card mb-4">
          <div className="card-header">
            <h3>Evolução ao longo do tempo</h3>
            <span className="text-xs text-muted">📐 Matemática · 📖 Português</span>
          </div>
          <div className="card-body">
            <div className="chart-container">
              <LineChart data={lineData} options={lineOptions} />
            </div>
            <p className="text-xs text-muted mt-3">
              A proficiência SAEB é uma estimativa baseada em interpolação linear na escala oficial do SAEB
              para o 3º ano do Ensino Médio. O cálculo real usa TRI (Teoria de Resposta ao Item) com
              parâmetros calibrados por item — esta é uma aproximação para fins de simulação.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
