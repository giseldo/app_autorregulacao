import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import {
  getActiveCourse,
  getCourseOverview,
  getRecommendationsSummary,
  getRecommendationEvaluationSummary,
  getAutoVsManualComparison,
  getEvaluationByConstruct,
} from "@/lib/professorData";
import { ALL_CONSTRUCTS } from "@/lib/mslq";
import { holmAdjust, pairedTTest, wilcoxonSignedRank } from "@/lib/stats";
import { BarChart } from "@/components/charts/BarChart";
import { EvaluationReminderButton } from "@/components/EvaluationReminderButton";

function avg(values: (number | null | undefined)[]): number {
  const nums = values.filter((v): v is number => v != null);
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
}


/** Faixas usuais de leitura do alfa de Cronbach. */
function alphaLabel(a: number): string {
  if (a >= 0.9) return "excelente";
  if (a >= 0.8) return "bom";
  if (a >= 0.7) return "aceitável";
  if (a >= 0.6) return "questionável";
  return "baixo";
}

function fmtP(p: number): string {
  return p < 0.001 ? "< 0,001" : p.toFixed(3).replace(".", ",");
}

/** Convenção de Cohen para o dz de medidas repetidas. */
function efeitoLabel(d: number): string {
  const abs = Math.abs(d);
  if (abs < 0.2) return "desprezível";
  if (abs < 0.5) return "pequeno";
  if (abs < 0.8) return "médio";
  return "grande";
}

export default async function DashboardConsolidadoPage() {
  const { profile } = await requireProfile("professor");
  const course = await getActiveCourse(profile.id);

  if (!course) {
    return (
      <>
        <div className="page-header">
          <h2>Dashboard Consolidado 🧭</h2>
          <p>Visão consolidada do questionário de autorregulação e das recomendações enviadas.</p>
        </div>
        <div className="empty-state">
          <div className="icon">🏫</div>
          <p>
            Nenhuma turma sincronizada ainda. Vá em{" "}
            <Link href="/professor/turma" style={{ color: "var(--primary)" }}>
              Turma
            </Link>{" "}
            para importar sua turma do Google Classroom.
          </p>
        </div>
      </>
    );
  }

  const [{ students, reliability }, recs, evalSummary, autoVsManual, porConstruto] = await Promise.all([
    getCourseOverview(course.id),
    getRecommendationsSummary(course.id),
    getRecommendationEvaluationSummary(course.id),
    getAutoVsManualComparison(course.id),
    getEvaluationByConstruct(course.id),
  ]);

  const preStudents = students.filter((s) => s.byRound.pre);
  const posStudents = students.filter((s) => s.byRound.pos);
  const pairStudents = students.filter((s) => s.byRound.pre && s.byRound.pos);

  const prePosBarData = {
    labels: ALL_CONSTRUCTS.map((c) => `${c.icon} ${c.label}`),
    datasets: [
      {
        label: "Pré-teste",
        data: ALL_CONSTRUCTS.map((c) =>
          Number(avg(pairStudents.map((s) => s.byRound.pre!.scores[c.constructo])).toFixed(2))
        ),
        backgroundColor: "#94A3B8CC",
        borderRadius: 6,
      },
      {
        label: "Pós-teste",
        data: ALL_CONSTRUCTS.map((c) =>
          Number(avg(pairStudents.map((s) => s.byRound.pos!.scores[c.constructo])).toFixed(2))
        ),
        backgroundColor: "#4F46E5CC",
        borderRadius: 6,
      },
    ],
  };
  const prePosBarOptions = {
    indexAxis: "y" as const,
    scales: { x: { min: 1, max: 7, ticks: { stepSize: 1 } } },
    plugins: { legend: { position: "bottom" as const } },
  };

  // Necessidade inicial mais comum: construto com mais alunos abaixo do limite no pré-teste.
  const necessidadeRanking = ALL_CONSTRUCTS.map((c) => {
    const vals = preStudents.map((s) => s.byRound.pre!.scores[c.constructo]).filter((v): v is number => v != null);
    const below = vals.filter((v) => v < course.limite).length;
    return { construct: c, below, total: vals.length };
  }).sort((a, b) => b.below - a.below);
  const necessidade = necessidadeRanking[0];

  // Construto que mais variou (em módulo) entre pré e pós, entre os pares analisados.
  const deltaRanking = ALL_CONSTRUCTS.map((c) => {
    const diffs = pairStudents
      .map((s) => {
        const pre = s.byRound.pre!.scores[c.constructo];
        const pos = s.byRound.pos!.scores[c.constructo];
        return pre != null && pos != null ? pos - pre : null;
      })
      .filter((v): v is number => v != null);
    const meanDiff = diffs.length ? diffs.reduce((a, b) => a + b, 0) / diffs.length : 0;
    return { construct: c, meanDiff, n: diffs.length };
  }).sort((a, b) => Math.abs(b.meanDiff) - Math.abs(a.meanDiff));
  const maiorVariacao = deltaRanking[0];

  // Teste de significância por construto, sobre os MESMOS pares (aluno com pré
  // e pós). t pareado + Wilcoxon (não-paramétrico, mais adequado a n pequeno em
  // escala Likert) e dz de Cohen; o p do t ainda passa por Holm porque são 6
  // testes na mesma amostra.
  const testes = ALL_CONSTRUCTS.map((c) => {
    const pre: number[] = [];
    const pos: number[] = [];
    for (const s of pairStudents) {
      const a = s.byRound.pre!.scores[c.constructo];
      const b = s.byRound.pos!.scores[c.constructo];
      if (a != null && b != null) {
        pre.push(a);
        pos.push(b);
      }
    }
    return { construct: c, t: pairedTTest(pre, pos), w: wilcoxonSignedRank(pre, pos) };
  });
  const holm = holmAdjust(testes.map((r) => r.t?.p ?? 1));
  const significativos = testes.filter((r, i) => r.t && holm[i] < 0.05).length;

  const THRESHOLD = 0.05;
  const overallDiffs = pairStudents.map((s) => s.byRound.pos!.overallScore - s.byRound.pre!.overallScore);
  const melhoraram = overallDiffs.filter((d) => d > THRESHOLD).length;
  const pioraram = overallDiffs.filter((d) => d < -THRESHOLD).length;
  const estaveis = overallDiffs.length - melhoraram - pioraram;

  const recByConstructMax = Math.max(1, ...recs.byConstruct.map((r) => r.count));

  return (
    <>
      <div className="page-header flex items-center justify-between" style={{ flexWrap: "wrap", gap: 12 }}>
        <div>
          <h2>Dashboard Consolidado 🧭</h2>
          <p>
            Turma: <strong>{course.name}</strong> — questionário de autorregulação (pré/pós) e recomendações
            enviadas, em um único painel.
          </p>
        </div>
        <a href={`/api/professor/export?course_id=${course.id}`} className="btn btn-secondary btn-sm">
          ⬇️ Exportar XLSX
        </a>
        <a
          href={`/api/professor/export?course_id=${course.id}&format=csv-longo`}
          className="btn btn-secondary btn-sm"
          title="Uma linha por resposta, respondente identificado só por código (P001…) — para R, jamovi ou SPSS"
        >
          ⬇️ Exportar CSV (formato longo, anônimo)
        </a>
      </div>

      <div className="grid-4 mb-4">
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#EEF2FF" }}>📝</div>
          <div className="stat-content">
            <div className="label">Respostas válidas — pré</div>
            <div className="value">{preStudents.length}</div>
            <div className="delta text-muted">de {students.length} aluno(s) matriculado(s)</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#ECFDF5" }}>✅</div>
          <div className="stat-content">
            <div className="label">Respostas válidas — pós</div>
            <div className="value">{posStudents.length}</div>
            <div className="delta text-muted">de {students.length} aluno(s) matriculado(s)</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#F5F3FF" }}>🔗</div>
          <div className="stat-content">
            <div className="label">Pares analisados</div>
            <div className="value">{pairStudents.length}</div>
            <div className="delta text-muted">aluno(s) com pré e pós</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#FFFBEB" }}>✉️</div>
          <div className="stat-content">
            <div className="label">Recomendações enviadas</div>
            <div className="value">{recs.total}</div>
            <div className="delta text-muted">
              {recs.personalizadas} personalizada(s) · {recs.controle} turma toda
            </div>
          </div>
        </div>
      </div>

      <div className="grid-2 mb-4">
        <div className="card">
          <div className="card-header">
            <h3>Perfil médio de autorregulação</h3>
            <span className="text-xs text-muted">pares pré × pós · escala de 1 a 7</span>
          </div>
          <div className="card-body">
            {pairStudents.length === 0 ? (
              <p className="text-sm text-muted">
                Ainda não há alunos com pré-teste e pós-teste registrados para comparar.
              </p>
            ) : (
              <div className="chart-container" style={{ height: 320 }}>
                <BarChart data={prePosBarData} options={prePosBarOptions} />
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3>Avaliação das recomendações</h3>
            <span className="text-xs text-muted">{evalSummary.count} avaliação(ões) recebida(s)</span>
          </div>
          <div className="card-body">
            {evalSummary.count === 0 || evalSummary.overallAvg == null ? (
              <>
                <p className="text-sm text-muted mb-3">
                  Nenhum aluno avaliou uma recomendação ainda. A avaliação fica disponível para o aluno em{" "}
                  <strong>Recomendações Recebidas</strong>, logo abaixo de cada recomendação.
                </p>
                <EvaluationReminderButton />
              </>
            ) : (
              <>
                <div style={{ fontSize: 34, fontWeight: 800, color: "var(--primary)", lineHeight: 1 }}>
                  {evalSummary.overallAvg.toFixed(2)}{" "}
                  <span style={{ fontSize: 15, fontWeight: 600, color: "var(--text-muted)" }}>/ 7</span>
                </div>
                <div className="progress-bar" style={{ marginTop: 12, marginBottom: 10 }}>
                  <div
                    className="progress-fill"
                    style={{ width: `${(evalSummary.overallAvg / 7) * 100}%`, background: "var(--secondary)" }}
                  />
                </div>
                <p className="text-sm text-muted" style={{ marginBottom: 16 }}>
                  <strong>{Math.round((evalSummary.favorablePct ?? 0) * 100)}%</strong> das respostas foram
                  favoráveis (5 a 7).
                </p>

                <div className="grid-2" style={{ gap: 12, marginBottom: 16 }}>
                  <div className="stat-card" style={{ padding: "12px 14px", boxShadow: "none", background: "var(--bg)" }}>
                    <div className="stat-content">
                      <div className="label">Consistência interna</div>
                      <div className="value" style={{ fontSize: 17 }}>
                        {evalSummary.cronbachAlpha != null ? `α = ${evalSummary.cronbachAlpha.toFixed(3)}` : "—"}
                      </div>
                    </div>
                  </div>
                  <div className="stat-card" style={{ padding: "12px 14px", boxShadow: "none", background: "var(--bg)" }}>
                    <div className="stat-content">
                      <div className="label">Mediana geral</div>
                      <div className="value" style={{ fontSize: 17 }}>{evalSummary.medianOverall?.toFixed(2)}</div>
                    </div>
                  </div>
                </div>

                <div className="mb-3">
                  <EvaluationReminderButton />
                </div>

                {evalSummary.items.map((it) => (
                  <div className="construct-item" key={it.key}>
                    <div className="construct-header">
                      <span className="construct-name">{it.label}</span>
                      <span className="construct-desc">{it.avg.toFixed(2)}</span>
                    </div>
                    <div className="progress-bar">
                      <div className="progress-fill" style={{ width: `${(it.avg / 7) * 100}%`, background: "var(--primary)" }} />
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header">
          <h3>Significância estatística (pré × pós)</h3>
          <span className="text-xs text-muted">
            {pairStudents.length} par(es) · α = 0,05 · p do t corrigido por Holm
          </span>
        </div>
        <div className="card-body">
          {pairStudents.length < 2 ? (
            <p className="text-sm text-muted">
              São necessários pelo menos 2 alunos com pré-teste e pós-teste para calcular os testes.
            </p>
          ) : (
            <>
              <div style={{ overflowX: "auto" }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Construto</th>
                      <th>n</th>
                      <th>Pré</th>
                      <th>Pós</th>
                      <th>Δ</th>
                      <th>t (gl)</th>
                      <th>p (t)</th>
                      <th>p Holm</th>
                      <th>p (Wilcoxon)</th>
                      <th>dz</th>
                    </tr>
                  </thead>
                  <tbody>
                    {testes.map((r, i) => {
                      const t = r.t;
                      const sig = t != null && holm[i] < 0.05;
                      return (
                        <tr key={r.construct.constructo}>
                          <td>
                            {r.construct.icon} {r.construct.label}
                          </td>
                          <td>{t?.n ?? "—"}</td>
                          <td>{t ? t.meanPre.toFixed(2) : "—"}</td>
                          <td>{t ? t.meanPos.toFixed(2) : "—"}</td>
                          <td style={{ color: t && t.meanDiff < 0 ? "var(--danger)" : "var(--secondary)" }}>
                            {t ? `${t.meanDiff > 0 ? "+" : ""}${t.meanDiff.toFixed(2)}` : "—"}
                          </td>
                          <td>{t ? `${t.t.toFixed(2)} (${t.df})` : "—"}</td>
                          <td>{t ? fmtP(t.p) : "—"}</td>
                          <td>
                            {t ? (
                              <span className={`mini-badge score-badge ${sig ? "score-high" : "score-low"}`}>
                                {fmtP(holm[i])}
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td>{r.w ? fmtP(r.w.p) : "—"}</td>
                          <td>{t ? `${t.d.toFixed(2)} (${efeitoLabel(t.d)})` : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted mt-3">
                Δ = média do pós menos a do pré (positivo = melhorou). <strong>dz</strong> é o d de Cohen para
                medidas repetidas (Δ dividido pelo desvio-padrão das diferenças). O <strong>p Holm</strong> é o
                que deve ser lido como resultado: já corrige os {ALL_CONSTRUCTS.length} testes feitos na mesma
                amostra. O Wilcoxon usa aproximação normal — com menos de 10 pares, trate-o como indicativo.
                &quot;—&quot; aparece quando não há variação nas diferenças (nada a testar).
              </p>
            </>
          )}
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header">
          <h3>Recomendação automática × recomendação do professor</h3>
          <span className="text-xs text-muted">
            {autoVsManual.auto.enviadas + autoVsManual.manual.enviadas} recomendação(ões) enviada(s)
          </span>
        </div>
        <div className="card-body">
          {autoVsManual.auto.enviadas + autoVsManual.manual.enviadas === 0 ? (
            <p className="text-sm text-muted">Nenhuma recomendação enviada nesta turma ainda.</p>
          ) : (
            <>
              <div style={{ overflowX: "auto" }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Origem</th>
                      <th>Enviadas</th>
                      <th>Lidas</th>
                      <th>Avaliadas</th>
                      <th>Nota média (1–7)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { label: "🤖 Automática", g: autoVsManual.auto },
                      { label: "✍️ Escrita pelo professor", g: autoVsManual.manual },
                    ].map(({ label, g }) => (
                      <tr key={label}>
                        <td>{label}</td>
                        <td>{g.enviadas}</td>
                        <td>
                          {g.lidas}
                          {g.enviadas > 0 && (
                            <span className="text-muted"> ({Math.round((g.lidas / g.enviadas) * 100)}%)</span>
                          )}
                        </td>
                        <td>
                          {g.avaliadas}
                          {g.enviadas > 0 && (
                            <span className="text-muted"> ({Math.round((g.avaliadas / g.enviadas) * 100)}%)</span>
                          )}
                        </td>
                        <td>
                          {g.notaMedia != null ? (
                            <span
                              className={`mini-badge score-badge ${g.notaMedia >= 5 ? "score-high" : "score-low"}`}
                            >
                              {g.notaMedia.toFixed(2)}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted mt-3">
                {autoVsManual.teste ? (
                  <>
                    Diferença de nota entre as duas origens: {autoVsManual.teste.meanDiff > 0 ? "+" : ""}
                    {autoVsManual.teste.meanDiff.toFixed(2)} a favor da{" "}
                    {autoVsManual.teste.meanDiff > 0 ? "automática" : "escrita pelo professor"} — t de Welch ={" "}
                    {autoVsManual.teste.t.toFixed(2)} (gl = {autoVsManual.teste.df.toFixed(1)}), p ={" "}
                    {fmtP(autoVsManual.teste.p)}, d = {autoVsManual.teste.d.toFixed(2)} (
                    {efeitoLabel(autoVsManual.teste.d)}).{" "}
                    {autoVsManual.teste.p < 0.05
                      ? "Diferença significativa a 5%."
                      : "Diferença não significativa a 5%."}
                  </>
                ) : (
                  <>
                    Ainda não há avaliações suficientes nos dois grupos (mínimo de 2 em cada) para comparar as
                    notas estatisticamente. As colunas acima já valem como descrição.
                  </>
                )}{" "}
                Grupos independentes (recomendações diferentes), por isso t de Welch e não o t pareado usado no
                pré × pós.
              </p>
            </>
          )}
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header">
          <h3>Confiabilidade do instrumento nesta turma</h3>
          <span className="text-xs text-muted">
            α de Cronbach · {reliability.overall.n} aplicação(ões) completa(s)
          </span>
        </div>
        <div className="card-body">
          {reliability.overall.n < 2 ? (
            <p className="text-sm text-muted">
              São necessárias pelo menos 2 aplicações completas para calcular a consistência interna.
            </p>
          ) : (
            <>
              <div style={{ overflowX: "auto" }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Construto</th>
                      <th>Itens</th>
                      <th>Aplicações</th>
                      <th>α</th>
                      <th>Leitura</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reliability.byConstruct.map((c) => (
                      <tr key={c.constructo}>
                        <td>
                          {c.icon} {c.label}
                        </td>
                        <td>{c.itens}</td>
                        <td>{c.n}</td>
                        <td>
                          {c.alpha != null ? (
                            <span
                              className={`mini-badge score-badge ${c.alpha >= 0.7 ? "score-high" : "score-low"}`}
                            >
                              {c.alpha.toFixed(3)}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="text-muted">{c.alpha != null ? alphaLabel(c.alpha) : "sem dado"}</td>
                      </tr>
                    ))}
                    <tr>
                      <td>
                        <strong>Instrumento completo</strong>
                      </td>
                      <td>
                        <strong>{reliability.overall.itens}</strong>
                      </td>
                      <td>
                        <strong>{reliability.overall.n}</strong>
                      </td>
                      <td>
                        <strong>
                          {reliability.overall.alpha != null ? reliability.overall.alpha.toFixed(3) : "—"}
                        </strong>
                      </td>
                      <td className="text-muted">
                        {reliability.overall.alpha != null ? alphaLabel(reliability.overall.alpha) : "sem dado"}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted mt-3">
                Consistência interna dos itens de cada construto nas respostas desta turma (todas as rodadas
                entram — o que se mede aqui é o questionário, não a evolução do aluno). Convenção usual: α ≥ 0,70
                é aceitável. Uma aplicação só entra no cálculo de um construto se respondeu todos os itens dele.
              </p>
            </>
          )}
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header">
          <h3>Eficácia por tipo de recomendação</h3>
          <span className="text-xs text-muted">avaliações agrupadas pelo construto alvo da recomendação</span>
        </div>
        <div className="card-body">
          {porConstruto.length === 0 ? (
            <p className="text-sm text-muted">
              Nenhuma recomendação avaliada nesta turma ainda — a comparação por tipo aparece quando os alunos
              começarem a avaliar em <strong>Recomendações Recebidas</strong>.
            </p>
          ) : (
            <>
              <div style={{ overflowX: "auto" }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Construto alvo</th>
                      <th>Avaliações</th>
                      <th>Nota média (1–7)</th>
                      <th>Favoráveis</th>
                    </tr>
                  </thead>
                  <tbody>
                    {porConstruto.map((g) => {
                      const def = ALL_CONSTRUCTS.find((c) => c.constructo === g.constructo);
                      return (
                        <tr key={g.constructo}>
                          <td>{def ? `${def.icon} ${def.label}` : g.constructo}</td>
                          <td>{g.avaliacoes}</td>
                          <td>
                            {g.notaMedia != null ? (
                              <span
                                className={`mini-badge score-badge ${g.notaMedia >= 5 ? "score-high" : "score-low"}`}
                              >
                                {g.notaMedia.toFixed(2)}
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td>
                            {g.favoravelPct != null ? `${Math.round(g.favoravelPct * 100)}%` : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted mt-3">
                A recomendação não registra qual modelo de recomendação originou o texto, então o agrupamento usa o
                construto alvo — na prática, cada modelo cobre um conjunto de construtos. Com poucas avaliações por
                grupo, os números são indicativos: servem para apontar quais temas ressoam mais com a turma, não
                para ranquear modelos estatisticamente.
              </p>
            </>
          )}
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header">
          <h3>Recomendações por construto</h3>
          <span className="text-xs text-muted">{recs.total} enviada(s) no total</span>
        </div>
        <div className="card-body">
          {recs.total === 0 ? (
            <p className="text-sm text-muted">Nenhuma recomendação enviada nesta turma ainda.</p>
          ) : (
            recs.byConstruct.map(({ constructo, count }) => {
              const def = ALL_CONSTRUCTS.find((c) => c.constructo === constructo)!;
              const pct = Math.round((count / recByConstructMax) * 100);
              return (
                <div className="construct-item" key={constructo}>
                  <div className="construct-header">
                    <span className="construct-name">
                      {def.icon} {def.label}
                    </span>
                    <span className="construct-desc">{count}</span>
                  </div>
                  <div className="progress-bar">
                    <div className="progress-fill" style={{ width: `${pct}%`, background: "var(--primary)" }} />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="grid-3">
        <div className="card" style={{ borderLeft: "4px solid var(--secondary)" }}>
          <div className="card-body">
            <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Principal necessidade inicial</h3>
            {necessidade && necessidade.total > 0 ? (
              <>
                <span className="rec-tag" style={{ background: "#d1fae5", color: "#065f46" }}>
                  {necessidade.construct.icon} {necessidade.construct.label}
                </span>
                <p className="text-sm text-muted" style={{ marginTop: 12 }}>
                  {necessidade.below} de {necessidade.total} aluno(s) (
                  {Math.round((necessidade.below / necessidade.total) * 100)}%) apresentaram escore abaixo do limite
                  configurado ({course.limite}) no pré-teste — maior proporção entre os {ALL_CONSTRUCTS.length}{" "}
                  construtos.
                </p>
              </>
            ) : (
              <p className="text-sm text-muted">Ainda não há respostas de pré-teste para calcular.</p>
            )}
          </div>
        </div>

        <div className="card" style={{ borderLeft: "4px solid var(--primary)" }}>
          <div className="card-body">
            <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Comparação pré × pós</h3>
            {pairStudents.length > 0 ? (
              <p className="text-sm text-muted">
                Nos {pairStudents.length} par(es) analisados: 🔺 {melhoraram} melhoraram, 🔻 {pioraram} pioraram, ▪️{" "}
                {estaveis} estável(is) (média geral). O construto com maior variação foi{" "}
                <strong>{maiorVariacao.construct.label}</strong> (Δ = {maiorVariacao.meanDiff > 0 ? "+" : ""}
                {maiorVariacao.meanDiff.toFixed(2)}, n={maiorVariacao.n}).
              </p>
            ) : (
              <p className="text-sm text-muted">Ainda não há pares pré/pós suficientes para comparar.</p>
            )}
          </div>
        </div>

        <div className="card" style={{ borderLeft: "4px solid var(--warning)" }}>
          <div className="card-body">
            <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Leitura metodológica</h3>
            <span className="rec-tag" style={{ background: "#fffbeb", color: "#92400e" }}>
              Resultado exploratório
            </span>
            <p className="text-sm text-muted" style={{ marginTop: 12 }}>
              O app já calcula significância (t pareado, Wilcoxon, dz de Cohen e correção de Holm){" "}
              {significativos > 0
                ? `— ${significativos} construto(s) com diferença significativa após a correção.`
                : "— nenhum construto atingiu significância após a correção até agora."}{" "}
              Ainda assim, não há grupo de controle randomizado: os alunos não foram sorteados entre receber e
              não receber recomendação, então a mudança observada não pode ser atribuída causalmente às
              recomendações.
            </p>
          </div>
        </div>
      </div>

      <p className="text-xs text-muted mt-4">
        Dados agregados da turma sincronizada via Google Classroom. Fonte: NeoAVA-ARA.
      </p>
    </>
  );
}
