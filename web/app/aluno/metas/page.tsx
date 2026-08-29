import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getGoalsForStudent } from "@/lib/goals";
import { ALL_CONSTRUCTS, constructDef } from "@/lib/mslq";
import { CheckinForm, CloseGoalButtons, GoalPlanForm } from "@/components/GoalForms";
import { GoalCreationPanel } from "@/components/GoalCreationPanel";
import { scheduleSummary } from "@/lib/studentSchedule";

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function fmtPrazo(date: string) {
  // Coluna `date` (sem hora): forçar meio-dia evita o fuso empurrar para o dia anterior.
  return new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

export default async function MetasPage() {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();

  const [metas, { data: recomendacoes }] = await Promise.all([
    getGoalsForStudent(profile.id),
    supabase
      .from("recommendations")
      .select("id, title, constructo")
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const ativas = metas.filter((m) => m.goal.status === "ativa");
  const encerradas = metas.filter((m) => m.goal.status !== "ativa");

  return (
    <>
      <div className="page-header">
        <h2>Minhas Metas 🎯</h2>
        <p>
          Transforme uma recomendação em um combinado concreto e registre como foi. É o que separa &quot;li a
          recomendação&quot; de &quot;mudei alguma coisa&quot;.
        </p>
      </div>

      <div className="card mb-4">
        <div className="card-header">
          <h3>Nova meta</h3>
        </div>
        <div className="card-body">
          <GoalCreationPanel
            construtos={ALL_CONSTRUCTS.map((c) => ({ constructo: c.constructo, label: c.label, icon: c.icon }))}
            recomendacoes={recomendacoes ?? []}
          />
        </div>
      </div>

      {ativas.length === 0 && encerradas.length === 0 ? (
        <div className="empty-state">
          <div className="icon">🎯</div>
          <p>
            Você ainda não tem metas. Comece por uma pequena e específica — algo que dê para dizer, no fim da
            semana, se aconteceu ou não.
          </p>
        </div>
      ) : (
        <>
          <div className="card mb-4">
            <div className="card-header">
              <h3>Em andamento</h3>
              <span className="text-xs text-muted">{ativas.length} meta(s)</span>
            </div>
            <div className="card-body">
              {ativas.length === 0 ? (
                <p className="text-sm text-muted">Nenhuma meta em andamento no momento.</p>
              ) : (
                ativas.map(({ goal, checkins, aderencia }) => {
                  const def = goal.constructo ? constructDef(goal.constructo) : undefined;
                  const schedule = scheduleSummary(goal);
                  return (
                    <div className="construct-item" key={goal.id} style={{ paddingBottom: 18 }}>
                      <div className="construct-header">
                        <span className="construct-name">{goal.titulo}</span>
                        {goal.prazo && <span className="construct-desc">até {fmtPrazo(goal.prazo)}</span>}
                      </div>
                      {goal.detalhe && <p className="text-sm text-muted">{goal.detalhe}</p>}
                      {schedule && (
                        <div className="goal-schedule-summary mt-3">
                          <strong>📅 Agenda:</strong> {schedule}
                          {goal.plano_obstaculo && <span> · Se houver distração: {goal.plano_obstaculo}</span>}
                        </div>
                      )}

                      <div className="flex items-center gap-3 mt-3" style={{ flexWrap: "wrap" }}>
                        {def && (
                          <span className="rec-tag">
                            {def.icon} {def.label}
                          </span>
                        )}
                        {aderencia != null && (
                          <span
                            className={`mini-badge score-badge ${aderencia >= 0.5 ? "score-high" : "score-low"}`}
                          >
                            cumpriu {Math.round(aderencia * 100)}% dos registros
                          </span>
                        )}
                        <span className="text-xs text-muted">criada em {fmtDate(goal.created_at)}</span>
                      </div>

                      {checkins.length > 0 && (
                        <ul className="text-xs text-muted mt-3" style={{ paddingLeft: 18 }}>
                          {checkins.slice(0, 4).map((c) => (
                            <li key={c.id}>
                              {c.cumpriu ? "✅" : "❌"} {fmtDate(c.created_at)}
                              {c.comentario ? ` — ${c.comentario}` : ""}
                            </li>
                          ))}
                        </ul>
                      )}

                      <div className="flex items-center gap-3 mt-3" style={{ flexWrap: "wrap" }}>
                        <Link href={`/aluno/sessao?goal=${goal.id}`} className="btn btn-primary btn-sm">
                          ⏱️ Começar sessão
                        </Link>
                        <CheckinForm goalId={goal.id} />
                        <CloseGoalButtons goalId={goal.id} />
                      </div>
                      <div className="mt-3">
                        <GoalPlanForm goal={goal} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {encerradas.length > 0 && (
            <div className="card">
              <div className="card-header">
                <h3>Encerradas</h3>
                <span className="text-xs text-muted">{encerradas.length}</span>
              </div>
              <div className="card-body">
                {encerradas.map(({ goal, aderencia }) => (
                  <div className="history-item" key={goal.id}>
                    <div className="history-date">
                      {goal.status === "concluida" ? "🎉 concluída" : "encerrada"}
                      {goal.closed_at ? ` em ${fmtDate(goal.closed_at)}` : ""}
                    </div>
                    <div>
                      <div className="text-sm">{goal.titulo}</div>
                      {aderencia != null && (
                        <div className="text-xs text-muted">
                          cumpriu {Math.round(aderencia * 100)}% dos registros
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
