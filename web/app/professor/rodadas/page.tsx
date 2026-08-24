import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { getActiveCourse } from "@/lib/professorData";
import { getRoundsOverview, ROUND_LABEL } from "@/lib/rounds";
import { CloseRoundButton, CreateRoundForm, PublishInviteButton } from "@/components/RoundForms";

function fmt(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default async function RodadasPage() {
  const { profile } = await requireProfile("professor");
  const course = await getActiveCourse(profile.id);

  if (!course) {
    return (
      <>
        <div className="page-header">
          <h2>Rodadas de Aplicação 📅</h2>
          <p>Janelas em que a turma responde o questionário.</p>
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

  const rodadas = await getRoundsOverview(course.id);
  const aberta = rodadas.find((r) => r.aberta);

  return (
    <>
      <div className="page-header">
        <h2>Rodadas de Aplicação 📅</h2>
        <p>
          Turma: <strong>{course.name}</strong> — abra uma janela de coleta e acompanhe quem já respondeu.
        </p>
      </div>

      <div className="card mb-4">
        <div className="card-header">
          <h3>Abrir nova rodada</h3>
        </div>
        <div className="card-body">
          <p className="text-sm mb-3">
            Enquanto a rodada estiver aberta, todo questionário respondido pelos alunos <strong>no app</strong>{" "}
            entra nela já marcado como pré-teste, pós-teste ou 3ª aplicação — que é o que alimenta a comparação
            pré × pós e os testes de significância do{" "}
            <Link href="/professor/dashboard-consolidado" style={{ color: "var(--primary)" }}>
              Dashboard Consolidado
            </Link>
            . Fora de uma rodada o aluno ainda pode responder, mas a resposta não fica marcada.
          </p>
          <CreateRoundForm bloqueada={aberta != null} />
        </div>
      </div>

      {rodadas.length === 0 ? (
        <div className="empty-state">
          <div className="icon">📅</div>
          <p>Nenhuma rodada criada ainda. Abra a primeira acima para começar a coleta pelo app.</p>
        </div>
      ) : (
        rodadas.map(({ round, aberta: estaAberta, responderam, total, participantes }) => {
          const pct = total > 0 ? Math.round((responderam / total) * 100) : 0;
          const faltam = participantes.filter((p) => !p.respondeu);
          return (
            <div className="card mb-4" key={round.id}>
              <div className="card-header">
                <h3>
                  {round.name}{" "}
                  <span className={`mini-badge score-badge ${estaAberta ? "score-high" : "score-low"}`}>
                    {estaAberta ? "aberta" : "fechada"}
                  </span>
                </h3>
                <span className="text-xs text-muted">{ROUND_LABEL[round.round]}</span>
              </div>
              <div className="card-body">
                <p className="text-xs text-muted mb-3">
                  Aberta em {fmt(round.opens_at)}
                  {round.closes_at ? ` · fecha em ${fmt(round.closes_at)}` : " · sem prazo definido"}
                </p>

                <div className="flex items-center gap-3 mb-3" style={{ flexWrap: "wrap" }}>
                  <strong>
                    {responderam} de {total} responderam ({pct}%)
                  </strong>
                  <div className="progress-bar" style={{ flex: 1, minWidth: 180 }}>
                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>

                {estaAberta && (
                  <div className="flex items-center gap-3 mb-3" style={{ flexWrap: "wrap" }}>
                    <PublishInviteButton roundId={round.id} />
                    {faltam.length > 0 && <PublishInviteButton roundId={round.id} apenasFaltantes />}
                    <CloseRoundButton roundId={round.id} />
                  </div>
                )}

                {faltam.length === 0 ? (
                  <p className="text-sm" style={{ color: "var(--secondary)" }}>
                    ✅ Todo mundo da turma já respondeu esta rodada.
                  </p>
                ) : (
                  <>
                    <p className="text-sm mb-3">Ainda não responderam ({faltam.length}):</p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {faltam.map((p) => (
                        <span
                          key={p.email}
                          className="rec-tag"
                          style={{ background: "var(--bg)", color: "var(--text-muted)" }}
                          title={p.email}
                        >
                          {p.name}
                          {p.studentId == null ? " (nunca logou)" : ""}
                        </span>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          );
        })
      )}
    </>
  );
}
