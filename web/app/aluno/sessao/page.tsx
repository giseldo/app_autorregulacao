import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { StudySessionStartForm } from "@/components/StudySessionForms";

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export default async function StudySessionPage({ searchParams }: { searchParams: Promise<{ goal?: string }> }) {
  const { profile } = await requireProfile("aluno");
  const { goal } = await searchParams;
  const supabase = await createClient();
  const [{ data: goals }, { data: sessions }] = await Promise.all([
    supabase
      .from("study_goals")
      .select("id, titulo, duracao_minutos")
      .eq("student_id", profile.id)
      .eq("status", "ativa")
      .order("created_at", { ascending: false }),
    supabase
      .from("study_sessions")
      .select("*")
      .eq("student_id", profile.id)
      .order("started_at", { ascending: false })
      .limit(8),
  ]);

  const active = (sessions ?? []).find((session) => session.status === "em_andamento");
  return (
    <>
      <div className="page-header">
        <h2>Sessão de Estudo ⏱️</h2>
        <p>Defina uma intenção, estude com foco e termine recuperando o conteúdo sem consultar.</p>
      </div>

      {active && (
        <div className="alert alert-warning mb-4">
          <span>⏱️</span>
          <div>
            <strong>Você já tem uma sessão em andamento:</strong> {active.conteudo}
            <div className="mt-2"><Link href={`/aluno/sessao/${active.id}`} className="btn btn-primary btn-sm">Retomar sessão</Link></div>
          </div>
        </div>
      )}

      <div className="card mb-4">
        <div className="card-header"><h3>Preparar uma nova sessão</h3></div>
        <div className="card-body">
          <StudySessionStartForm goals={goals ?? []} initialGoalId={goal} />
        </div>
      </div>

      <div className="card">
        <div className="card-header"><h3>Sessões recentes</h3></div>
        <div className="card-body">
          {!sessions?.length ? <p className="text-sm text-muted">Nenhuma sessão registrada ainda.</p> : sessions.map((session) => (
            <div key={session.id} className="history-item">
              <div className="history-date">{formatDate(session.started_at)}</div>
              <div>
                <strong className="text-sm">{session.conteudo}</strong>
                <div className="text-xs text-muted">
                  {session.status === "concluida" ? `✅ ${session.duracao_real_minutos ?? session.duracao_planejada_minutos} min` : session.status === "em_andamento" ? "⏱️ em andamento" : "sessão cancelada"}
                </div>
              </div>
              {session.status === "em_andamento" && <Link href={`/aluno/sessao/${session.id}`} className="btn btn-secondary btn-sm">Abrir</Link>}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

