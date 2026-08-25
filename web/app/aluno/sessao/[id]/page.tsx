import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { StudySessionTimer } from "@/components/StudySessionForms";

export default async function ActiveStudySessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { profile } = await requireProfile("aluno");
  const { id } = await params;
  const supabase = await createClient();
  const { data: session } = await supabase
    .from("study_sessions")
    .select("*")
    .eq("id", id)
    .eq("student_id", profile.id)
    .maybeSingle();
  if (!session) notFound();

  if (session.status !== "em_andamento") {
    return (
      <div className="card">
        <div className="card-body empty-state">
          <div className="icon">✅</div>
          <p>Esta sessão já foi encerrada.</p>
          <Link href="/aluno/sessao" className="btn btn-primary">Iniciar outra sessão</Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="page-header">
        <span className="rec-tag">sessão em andamento</span>
        <h2 className="mt-2">{session.conteudo}</h2>
        <p>Quando terminar, faça a recuperação ativa antes de consultar o material.</p>
      </div>
      <div className="card session-focus-card">
        <div className="card-body">
          <StudySessionTimer
            sessionId={session.id}
            startedAt={session.started_at}
            durationMinutes={session.duracao_planejada_minutos}
          />
        </div>
      </div>
    </>
  );
}

