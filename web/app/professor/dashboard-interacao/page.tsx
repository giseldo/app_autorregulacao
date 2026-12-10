import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { getActiveCourse, getCourseOverview } from "@/lib/professorData";
import { ALL_CONSTRUCTS } from "@/lib/mslq";
import { pearson, type CorrelationResult } from "@/lib/stats";
import { getCourseInteraction, topicCountKey, type CourseInteraction } from "@/lib/interactionData";
import type { EvaluationColumn, TopicColumn } from "@/lib/classroomTopics";
import { GoogleTokenMissingError } from "@/lib/google/classroom";
import { BarChart } from "@/components/charts/BarChart";
import { ClassroomBulkGradeButton } from "@/components/ClassroomBulkGradeButton";

function fmtDate(iso: string | null) {
  if (!iso) return "sem prazo";
  return new Date(`${iso}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function fmtP(p: number): string {
  return p < 0.001 ? "< 0,001" : p.toFixed(3).replace(".", ",");
}

/** Leitura usual da magnitude de r (Cohen). */
function forcaLabel(r: number): string {
  const abs = Math.abs(r);
  if (abs < 0.1) return "desprezível";
  if (abs < 0.3) return "fraca";
  if (abs < 0.5) return "moderada";
  return "forte";
}

function rateColor(rate: number) {
  if (rate >= 0.7) return "var(--secondary)";
  if (rate >= 0.4) return "#F59E0B";
  return "var(--danger)";
}

function fmtGrade(grade: number) {
  return grade.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
}

type TableColumn =
  | { kind: "topic"; column: TopicColumn }
  | { kind: "evaluation"; column: EvaluationColumn };

/** Colunas por tópico da tabela por aluno, com o tópico das avaliações
 * (AV1, AV2...) trocado por uma coluna com a nota de cada avaliação. */
function studentTableColumns(topics: TopicColumn[], evaluations: EvaluationColumn[]): TableColumn[] {
  const placed = new Set<string>();
  const columns: TableColumn[] = topics.flatMap((column): TableColumn[] => {
    const evs = evaluations.filter((e) => e.topicId === column.topicId);
    if (!evs.length) return [{ kind: "topic", column }];
    evs.forEach((e) => placed.add(e.id));
    return evs.map((e) => ({ kind: "evaluation", column: e }));
  });
  for (const e of evaluations) {
    if (!placed.has(e.id)) columns.push({ kind: "evaluation", column: e });
  }
  return columns;
}

function studentDeliveryRate(student: { turnedIn: number; pending: number }): number | null {
  const total = student.turnedIn + student.pending;
  return total > 0 ? student.turnedIn / total : null;
}

export default async function DashboardInteracaoPage() {
  const { profile } = await requireProfile("professor");
  const course = await getActiveCourse(profile.id);

  if (!course) {
    return (
      <>
        <div className="page-header">
          <h2>Participação no Classroom 🤝</h2>
        </div>
        <div className="empty-state">
          <div className="icon">🏫</div>
          <p>
            Sincronize uma turma em{" "}
            <Link href="/professor/turma" style={{ color: "var(--primary)" }}>
              Turma
            </Link>{" "}
            antes de ver a interação no Google Classroom.
          </p>
        </div>
      </>
    );
  }

  let data: CourseInteraction | undefined;
  let errorMessage: string | null = null;
  try {
    data = await getCourseInteraction(profile.id, course.id, course.google_course_id);
  } catch (e) {
    errorMessage =
      e instanceof GoogleTokenMissingError
        ? e.message
        : "Não foi possível ler os dados do Google Classroom: " +
          (e instanceof Error ? e.message : "erro desconhecido") +
          " — se você logou antes desta função existir, saia e entre novamente como professor para autorizar o novo escopo de leitura de atividades.";
  }

  const tableColumns = data ? studentTableColumns(data.topicColumns, data.evaluationColumns) : [];

  // Cruzamento com a autorregulação: os dois lados já existiam em telas
  // separadas. Aqui cada aluno vira um par (escore do construto, métrica de
  // interação), casados por e-mail — que é a chave que os dois lados têm.
  const { students: perfis } = await getCourseOverview(course.id);
  const escorePorEmail = new Map(
    perfis.filter((p) => p.latest).map((p) => [p.email.toLowerCase(), p.latest!.scores])
  );

  const METRICAS = [
    {
      key: "entrega",
      label: "Taxa de entrega",
      valor: studentDeliveryRate,
    },
    { key: "atrasos", label: "Entregas atrasadas", valor: (s: { late: number }) => s.late },
    { key: "nota", label: "Nota média", valor: (s: { avgGrade: number | null }) => s.avgGrade },
  ] as const;

  const correlacoes = data
    ? ALL_CONSTRUCTS.map((c) => ({
        construct: c,
        porMetrica: METRICAS.map((m) => {
          const xs: number[] = [];
          const ys: number[] = [];
          for (const aluno of data!.students) {
            const scores = escorePorEmail.get(aluno.email.toLowerCase());
            const score = scores?.[c.constructo];
            const metrica = m.valor(aluno);
            if (score != null && metrica != null) {
              xs.push(score);
              ys.push(metrica);
            }
          }
          return { metrica: m.label, resultado: pearson(xs, ys) as CorrelationResult | null };
        }),
      }))
    : [];

  const temCorrelacao = correlacoes.some((c) => c.porMetrica.some((m) => m.resultado != null));

  return (
    <>
      <div className="page-header">
        <h2>Participação no Classroom 🤝</h2>
        <p>
          Turma: <strong>{course.name}</strong> — atividades, entregas e avisos direto do Google Classroom.
        </p>
      </div>

      {errorMessage && (
        <div className="alert alert-danger mb-4">
          <span>⚠️</span>
          <div>{errorMessage}</div>
        </div>
      )}

      {data && (
        <>
          <div className="card mb-4">
            <div className="card-header">
              <h3>Correção em lote</h3>
            </div>
            <div className="card-body">
              <p className="text-sm text-muted mb-3">
                Padroniza as atividades publicadas em 100 pontos, atribui <strong>100</strong> aos trabalhos
                entregues e <strong>0</strong> aos não entregues, para todos os alunos, e devolve os trabalhos
                no Google Classroom. Notas existentes serão substituídas.
              </p>
              <ClassroomBulkGradeButton />
            </div>
          </div>

          <div className="grid-4 mb-4">
            <div className="stat-card">
              <div className="stat-icon" style={{ background: "#EEF2FF" }}>📝</div>
              <div className="stat-content">
                <div className="label">Atividades publicadas</div>
                <div className="value">{data.totalAssignments}</div>
                <div className="delta text-muted">courseWork no Classroom</div>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon" style={{ background: "#F5F3FF" }}>📣</div>
              <div className="stat-content">
                <div className="label">Avisos publicados</div>
                <div className="value">{data.totalAnnouncements}</div>
                <div className="delta text-muted">announcements no Classroom</div>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon" style={{ background: "#ECFDF5" }}>📈</div>
              <div className="stat-content">
                <div className="label">Taxa de entrega geral</div>
                <div className="value">{(data.submissionRate * 100).toFixed(0)}%</div>
                <div className={`delta ${data.submissionRate >= 0.7 ? "delta-up" : "delta-down"}`}>
                  {data.turnedInCount} de {data.totalSubmissions} entregas
                </div>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon" style={{ background: "#FEF2F2" }}>⏰</div>
              <div className="stat-content">
                <div className="label">Entregas atrasadas</div>
                <div className="value" style={{ color: data.lateCount > 0 ? "var(--danger)" : "var(--secondary)" }}>
                  {data.lateCount}
                </div>
                <div className="delta text-muted">late = true no Classroom</div>
              </div>
            </div>
          </div>

          {data.assignments.length === 0 ? (
            <div className="empty-state mb-4">
              <div className="icon">📝</div>
              <p>Nenhuma atividade (courseWork) publicada nesta turma ainda.</p>
            </div>
          ) : (
            <>
              <div className="card mb-4">
                <div className="card-header">
                  <h3>Taxa de entrega por atividade</h3>
                </div>
                <div className="card-body">
                  <div className="chart-container" style={{ height: Math.max(220, data.assignments.length * 34) }}>
                    <BarChart
                      data={{
                        labels: data.assignments.map((a) => a.title),
                        datasets: [
                          {
                            label: "% entregue",
                            data: data.assignments.map((a) => Number((a.rate * 100).toFixed(0))),
                            backgroundColor: "#4F46E5CC",
                            borderRadius: 6,
                          },
                        ],
                      }}
                      options={{
                        indexAxis: "y" as const,
                        scales: { x: { min: 0, max: 100, ticks: { stepSize: 20 } } },
                        plugins: { legend: { display: false } },
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="card mb-4">
                <div className="card-header">
                  <h3>Atividades</h3>
                </div>
                <div className="card-body" style={{ padding: 0 }}>
                  <div className="topic-groups">
                    {data.assignmentGroups.map((group) => {
                      const turnedIn = group.items.reduce((sum, a) => sum + a.turnedIn, 0);
                      const total = group.items.reduce((sum, a) => sum + a.total, 0);
                      const table = (
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Título</th>
                              <th>Prazo</th>
                              <th>Entregues</th>
                              <th>% entrega</th>
                            </tr>
                          </thead>
                          <tbody>
                            {group.items.map((a) => (
                              <tr key={a.id}>
                                <td>
                                  {a.alternateLink ? (
                                    <a href={a.alternateLink} target="_blank" rel="noreferrer" style={{ color: "var(--primary)" }}>
                                      {a.title}
                                    </a>
                                  ) : (
                                    a.title
                                  )}
                                </td>
                                <td>{fmtDate(a.dueDate)}</td>
                                <td>
                                  {a.turnedIn}/{a.total}
                                </td>
                                <td>
                                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                    <div className="progress-bar" style={{ width: 80 }}>
                                      <div
                                        className="progress-fill"
                                        style={{ width: `${(a.rate * 100).toFixed(0)}%`, background: rateColor(a.rate) }}
                                      />
                                    </div>
                                    <span className="text-xs text-muted">{(a.rate * 100).toFixed(0)}%</span>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      );

                      // Turma sem tópicos no Classroom: lista única, sem cabeçalho de grupo.
                      if (data.assignmentGroups.length === 1 && group.topicId === null) return <div key="all">{table}</div>;

                      return (
                        <details key={group.topicId ?? "sem-topico"} className="topic-group" open>
                          <summary className="topic-group-summary">
                            <span className="topic-group-name">{group.name}</span>
                            <span className="topic-group-count">
                              {group.items.length} atividade{group.items.length === 1 ? "" : "s"}
                              {total > 0 ? ` · ${Math.round((turnedIn / total) * 100)}% entregue` : ""}
                            </span>
                            <span className="topic-group-chevron" aria-hidden="true">⌄</span>
                          </summary>
                          {table}
                        </details>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}

          <div className="card mb-4">
            <div className="card-header">
              <h3>Autorregulação × interação</h3>
              <span className="text-xs text-muted">correlação de Pearson · α = 0,05</span>
            </div>
            <div className="card-body">
              {!temCorrelacao ? (
                <p className="text-sm text-muted">
                  Ainda não há alunos suficientes com <strong>questionário respondido</strong> e{" "}
                  <strong>atividade no Classroom</strong> ao mesmo tempo (mínimo de 3) para calcular a
                  correlação.
                </p>
              ) : (
                <>
                  <div style={{ overflowX: "auto" }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Construto</th>
                          {METRICAS.map((m) => (
                            <th key={m.key}>{m.label}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {correlacoes.map(({ construct, porMetrica }) => (
                          <tr key={construct.constructo}>
                            <td>
                              {construct.icon} {construct.label}
                            </td>
                            {porMetrica.map(({ metrica, resultado }) => (
                              <td key={metrica}>
                                {resultado ? (
                                  <>
                                    <span
                                      className={`mini-badge score-badge ${
                                        resultado.p < 0.05 ? "score-high" : "score-low"
                                      }`}
                                      title={`n = ${resultado.n} · ${forcaLabel(resultado.r)}`}
                                    >
                                      r = {resultado.r.toFixed(2)}
                                    </span>{" "}
                                    <span className="text-muted text-xs">p {fmtP(resultado.p)}</span>
                                  </>
                                ) : (
                                  "—"
                                )}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-xs text-muted mt-3">
                    Cada aluno entra como um par (escore do construto na aplicação mais recente × métrica de
                    interação no Classroom), casados por e-mail. Destacado quando p &lt; 0,05 — mas correlação
                    não é causa, e com turma pequena o r oscila muito. Um r negativo em &quot;Entregas
                    atrasadas&quot; é o resultado esperado: quanto maior o construto, menos atrasos.
                  </p>
                </>
              )}
            </div>
          </div>
          <div className="card">
            <div className="card-header">
              <h3>Interação por aluno</h3>
            </div>
            <div className="card-body" style={{ padding: 0 }}>
              {data.students.length === 0 ? (
                <p className="text-sm text-muted" style={{ padding: 14 }}>
                  Nenhum aluno sincronizado nesta turma ainda.
                </p>
              ) : (
                <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Aluno</th>
                      <th>Entregues</th>
                      <th>Pendentes</th>
                      <th>Percentual entregue</th>
                      {tableColumns.map((c) =>
                        c.kind === "topic" ? (
                          <th key={topicCountKey(c.column.topicId)} title={`Participação em ${c.column.name}`} className="topic-col">
                            {c.column.shortName}
                          </th>
                        ) : (
                          <th key={`av-${c.column.id}`} title={`Nota em ${c.column.title}`} className="topic-col">
                            {c.column.label}
                          </th>
                        )
                      )}
                      <th>Atrasos</th>
                      <th>Nota média</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.students.map((s) => {
                      const deliveryRate = studentDeliveryRate(s);
                      return (
                        <tr key={s.email}>
                          <td>{s.name}</td>
                          <td>{s.turnedIn}</td>
                          <td>{s.pending}</td>
                          <td>
                            {deliveryRate !== null ? (
                              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                <div className="progress-bar" style={{ width: 72 }}>
                                  <div
                                    className="progress-fill"
                                    style={{
                                      width: `${(deliveryRate * 100).toFixed(0)}%`,
                                      background: rateColor(deliveryRate),
                                    }}
                                  />
                                </div>
                                <strong>{(deliveryRate * 100).toFixed(0)}%</strong>
                              </div>
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                          {tableColumns.map((c) => {
                            if (c.kind === "evaluation") {
                              const ev = c.column;
                              const result = s.evaluations[ev.id];
                              const key = `av-${ev.id}`;
                              if (result?.grade != null) {
                                const color = ev.maxPoints ? rateColor(result.grade / ev.maxPoints) : undefined;
                                return (
                                  <td key={key} className="topic-col" title={`${ev.title}: nota ${fmtGrade(result.grade)}`}>
                                    <strong style={{ color }}>{fmtGrade(result.grade)}</strong>
                                    {ev.maxPoints ? <span className="topic-col-count">de {fmtGrade(ev.maxPoints)}</span> : null}
                                  </td>
                                );
                              }
                              return (
                                <td key={key} className="topic-col" title={ev.title}>
                                  {result?.turnedIn ? (
                                    <span className="topic-col-count">entregue, sem nota</span>
                                  ) : (
                                    <span className="text-muted">—</span>
                                  )}
                                </td>
                              );
                            }
                            const column = c.column;
                            const counts = s.byTopic[topicCountKey(column.topicId)];
                            if (!counts?.total) {
                              return (
                                <td key={topicCountKey(column.topicId)} className="topic-col">
                                  <span className="text-muted">—</span>
                                </td>
                              );
                            }
                            const rate = counts.turnedIn / counts.total;
                            return (
                              <td
                                key={topicCountKey(column.topicId)}
                                className="topic-col"
                                title={`${column.name}: ${counts.turnedIn} de ${counts.total} entregues`}
                              >
                                <strong style={{ color: rateColor(rate) }}>{Math.round(rate * 100)}%</strong>
                                <span className="topic-col-count">
                                  {counts.turnedIn}/{counts.total}
                                </span>
                              </td>
                            );
                          })}
                          <td>
                            {s.late > 0 ? (
                              <span className="score-badge score-low">{s.late}</span>
                            ) : (
                              <span className="text-muted">0</span>
                            )}
                          </td>
                          <td>{s.avgGrade != null ? s.avgGrade : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
