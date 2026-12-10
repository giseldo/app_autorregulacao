import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { getActiveCourseForStudent } from "@/lib/studentData";
import {
  getStudentClassroomDashboard,
  StudentClassroomUnavailableError,
} from "@/lib/studentClassroomData";
import type { StudentClassroomActivityStatus } from "@/lib/studentClassroomMetrics";

const STATUS_LABEL: Record<StudentClassroomActivityStatus, string> = {
  entregue: "Entregue",
  entregue_atraso: "Entregue com atraso",
  pendente: "Pendente",
  atrasada: "Atrasada",
};

const WORK_TYPE_LABEL: Record<string, string> = {
  ASSIGNMENT: "Atividade",
  SHORT_ANSWER_QUESTION: "Pergunta",
  MULTIPLE_CHOICE_QUESTION: "Questionário",
};

function fmtDate(value: string | null) {
  if (!value) return "Sem prazo";
  return new Date(`${value}T12:00:00Z`).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  });
}

function fmtDateTime(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
}

export default async function StudentClassroomDashboardPage() {
  const { profile } = await requireProfile("aluno");
  const course = await getActiveCourseForStudent(profile.id);

  if (!course) {
    return (
      <>
        <div className="page-header">
          <h2>Meu Google Sala de Aula 🎓</h2>
          <p>Acompanhe suas atividades e entregas em um só lugar.</p>
        </div>
        <div className="empty-state">
          <div className="icon">🏫</div>
          <p>Você ainda não está matriculado em uma turma sincronizada.</p>
        </div>
      </>
    );
  }

  let data;
  let errorMessage: string | null = null;
  try {
    data = await getStudentClassroomDashboard({
      studentId: profile.id,
      studentEmail: profile.email,
      course,
    });
  } catch (error) {
    errorMessage =
      error instanceof StudentClassroomUnavailableError
        ? error.message
        : "Não foi possível atualizar os dados do Google Sala de Aula agora.";
  }

  const updatedAt = new Date().toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });

  return (
    <>
      <div className="page-header classroom-page-header">
        <div>
          <h2>Meu Google Sala de Aula 🎓</h2>
          <p>
            Turma: <strong>{course.name}</strong> — seu progresso individual nas atividades do Classroom.
          </p>
        </div>
        <a href="/aluno/sala-de-aula" className="btn btn-outline btn-sm">
          🔄 Atualizar dados
        </a>
      </div>

      {errorMessage && (
        <div className="alert alert-danger mb-4">
          <span>⚠️</span>
          <div>
            <strong>Dados temporariamente indisponíveis.</strong>
            <div>{errorMessage}</div>
          </div>
        </div>
      )}

      {data && (
        <>
          <div className="classroom-summary-grid mb-4">
            <section className="card classroom-score-card" aria-labelledby="delivery-score-title">
              <div className="classroom-score-copy">
                <span className="classroom-eyebrow">Indicador de participação</span>
                <h3 id="delivery-score-title">Nota por entregas</h3>
                <p>
                  Cada atividade entregue vale a mesma fração. Entregando todas, você alcança a nota máxima.
                </p>
                <div className="classroom-formula">
                  {data.totalActivities > 0
                    ? `${data.completedCount} entregues ÷ ${data.totalActivities} atribuídas × 10`
                    : "A nota será calculada quando houver atividade atribuída."}
                </div>
              </div>
              <div
                className="classroom-score"
                aria-label={data.deliveryScore === null ? "Nota ainda não calculada" : `Nota ${data.deliveryScore} de 10`}
              >
                <strong>{data.deliveryScore !== null ? data.deliveryScore.toFixed(1).replace(".", ",") : "—"}</strong>
                <span>/ 10</span>
              </div>
              <div className="classroom-score-progress" aria-hidden="true">
                <span style={{ width: `${data.deliveryRate * 100}%` }} />
              </div>
            </section>

            <div className="classroom-kpi-grid">
              <div className="stat-card">
                <div className="stat-icon" style={{ background: "#ECFDF5" }}>✅</div>
                <div className="stat-content">
                  <div className="label">Concluídas</div>
                  <div className="value">{data.completedCount}</div>
                  <div className="delta text-muted">de {data.totalActivities} atribuídas</div>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon" style={{ background: "#FFF7ED" }}>📌</div>
                <div className="stat-content">
                  <div className="label">Pendentes</div>
                  <div className="value">{data.pendingCount}</div>
                  <div className="delta text-muted">inclui atividades atrasadas</div>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon" style={{ background: "#FEF2F2" }}>⏰</div>
                <div className="stat-content">
                  <div className="label">Atrasadas</div>
                  <div className="value" style={{ color: data.overdueCount ? "var(--danger)" : "var(--secondary)" }}>
                    {data.overdueCount}
                  </div>
                  <div className="delta text-muted">pendentes após o prazo</div>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon" style={{ background: "#EEF2FF" }}>📣</div>
                <div className="stat-content">
                  <div className="label">Avisos visíveis</div>
                  <div className="value">{data.totalAnnouncements}</div>
                  <div className="delta text-muted">publicados no Classroom</div>
                </div>
              </div>
            </div>
          </div>

          {data.classroomGradeAverage !== null && (
            <div className="alert alert-info mb-4">
              <span>📊</span>
              <div>
                <strong>Média das notas lançadas pelo professor: {data.classroomGradeAverage.toFixed(1).replace(".", ",")} / 10.</strong>{" "}
                Este valor usa apenas atividades já corrigidas e é diferente da nota por entregas acima.
              </div>
            </div>
          )}

          {data.overdueCount > 0 && (
            <div className="alert alert-warning mb-4">
              <span>🚨</span>
              <div>
                Você tem <strong>{data.overdueCount} atividade(s) atrasada(s)</strong>. Dentro de cada tópico, elas aparecem primeiro na lista para facilitar sua organização.
              </div>
            </div>
          )}

          <section className="card mb-4">
            <div className="card-header classroom-card-header">
              <div>
                <h3>Minhas atividades</h3>
                <span className="text-xs text-muted">Atualizado em {updatedAt}</span>
              </div>
              <span className="mini-badge">{Math.round(data.deliveryRate * 100)}% entregue</span>
            </div>
            {data.activities.length === 0 ? (
              <div className="empty-state classroom-empty">
                <div className="icon">🎉</div>
                <p>Nenhuma atividade publicada foi atribuída a você nesta turma.</p>
              </div>
            ) : (
              <div className="topic-groups">
                {data.activityGroups.map((group) => {
                  const delivered = group.items.filter(
                    (activity) => activity.status === "entregue" || activity.status === "entregue_atraso"
                  ).length;
                  const table = (
                    <div className="classroom-table-wrap">
                      <table className="data-table classroom-table">
                        <thead>
                          <tr>
                            <th>Atividade</th>
                            <th>Prazo</th>
                            <th>Situação</th>
                            <th>Nota do professor</th>
                            <th>Última interação</th>
                          </tr>
                        </thead>
                        <tbody>
                          {group.items.map((activity) => (
                            <tr key={activity.submissionId}>
                              <td>
                                <div className="classroom-activity-title">
                                  {activity.alternateLink ? (
                                    <a href={activity.alternateLink} target="_blank" rel="noreferrer">
                                      {activity.title} ↗
                                    </a>
                                  ) : (
                                    <strong>{activity.title}</strong>
                                  )}
                                  <span>{activity.workType ? WORK_TYPE_LABEL[activity.workType] ?? activity.workType : "Atividade"}</span>
                                </div>
                              </td>
                              <td>{fmtDate(activity.dueDate)}</td>
                              <td>
                                <span className={`classroom-status classroom-status-${activity.status}`}>
                                  {STATUS_LABEL[activity.status]}
                                </span>
                              </td>
                              <td>
                                {activity.assignedGrade !== null ? (
                                  <strong>
                                    {activity.assignedGrade}
                                    {activity.maxPoints !== null ? ` / ${activity.maxPoints}` : ""}
                                  </strong>
                                ) : (
                                  <span className="text-muted">Ainda não corrigida</span>
                                )}
                              </td>
                              <td>{fmtDateTime(activity.updatedAt)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );

                  // Turma sem tópicos no Classroom: lista única, sem cabeçalho de grupo.
                  if (data.activityGroups.length === 1 && group.topicId === null) return <div key="all">{table}</div>;

                  return (
                    <details key={group.topicId ?? "sem-topico"} className="topic-group" open>
                      <summary className="topic-group-summary">
                        <span className="topic-group-name">{group.name}</span>
                        <span className="topic-group-count">
                          {delivered}/{group.items.length} entregue{group.items.length === 1 ? "" : "s"}
                        </span>
                        <span className="topic-group-chevron" aria-hidden="true">⌄</span>
                      </summary>
                      {table}
                    </details>
                  );
                })}
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-header classroom-card-header">
              <div>
                <h3>Avisos recentes</h3>
                <span className="text-xs text-muted">Avisos gerais e os direcionados a você</span>
              </div>
            </div>
            <div className="card-body">
              {data.announcements.length === 0 ? (
                <p className="text-sm text-muted">Nenhum aviso publicado para você nesta turma.</p>
              ) : (
                <div className="classroom-announcement-list">
                  {data.announcements.map((announcement) => (
                    <article key={announcement.id} className="classroom-announcement">
                      <div>
                        <p>{announcement.text}</p>
                        <span>{fmtDateTime(announcement.creationTime)}</span>
                      </div>
                      {announcement.alternateLink && (
                        <a href={announcement.alternateLink} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
                          Abrir ↗
                        </a>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>

          <p className="text-xs text-muted mt-3">
            A nota por entregas é um indicador de acompanhamento do NeoAVA-ARA, não substitui a nota oficial da disciplina. Consulte o Google Sala de Aula para detalhes e orientações do professor.
          </p>
        </>
      )}

      {!data && !errorMessage && (
        <div className="empty-state">
          <div className="icon">📭</div>
          <p>Nenhum dado de atividade disponível.</p>
          <Link href="/aluno" className="btn btn-outline btn-sm">Voltar para Minha Semana</Link>
        </div>
      )}
    </>
  );
}
