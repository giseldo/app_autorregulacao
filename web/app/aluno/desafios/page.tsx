import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { constructDef } from "@/lib/mslq";
import { CloseChallengeForm, CreateChallengeButton } from "@/components/ChallengeForms";

function formatDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

export default async function ChallengesPage() {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();
  const { data: challenges } = await supabase
    .from("student_challenges")
    .select("*")
    .eq("student_id", profile.id)
    .order("created_at", { ascending: false });
  const active = (challenges ?? []).filter((challenge) => challenge.status === "ativa");
  const closed = (challenges ?? []).filter((challenge) => challenge.status !== "ativa");

  return (
    <>
      <div className="page-header">
        <h2>Meus Desafios 🧪</h2>
        <p>Experimente uma estratégia pequena por sete dias e observe o que realmente funciona para você.</p>
      </div>

      <div className="card mb-4">
        <div className="card-body challenge-callout">
          <div>
            <strong>Não sabe por onde começar?</strong>
            <p className="text-sm text-muted">O app usa o construto prioritário do seu perfil mais recente.</p>
          </div>
          <CreateChallengeButton />
        </div>
      </div>

      {active.length === 0 ? (
        <div className="empty-state mb-4">
          <div className="icon">🧪</div>
          <p>Nenhum desafio ativo. Você também pode transformar uma recomendação recebida em desafio.</p>
        </div>
      ) : (
        <div className="challenge-grid mb-4">
          {active.map((challenge) => {
            const def = constructDef(challenge.constructo);
            return (
              <article className="challenge-card" key={challenge.id}>
                <div className="challenge-card-top">
                  <span className="rec-tag">{def?.icon ?? "🧪"} {def?.label ?? challenge.constructo}</span>
                  {challenge.prazo && <span className="text-xs text-muted">até {formatDate(challenge.prazo)}</span>}
                </div>
                <h3>{challenge.titulo}</h3>
                <p>{challenge.instrucoes}</p>
                <CloseChallengeForm challengeId={challenge.id} />
              </article>
            );
          })}
        </div>
      )}

      {closed.length > 0 && (
        <div className="card">
          <div className="card-header"><h3>Experimentos anteriores</h3></div>
          <div className="card-body">
            {closed.map((challenge) => (
              <div className="history-item" key={challenge.id}>
                <div className="history-date">{challenge.status === "concluida" ? "✅ concluído" : "encerrado"}</div>
                <div>
                  <strong className="text-sm">{challenge.titulo}</strong>
                  {challenge.reflexao && <p className="text-xs text-muted mt-1">{challenge.reflexao}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

