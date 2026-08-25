"use client";

import { useActionState, useEffect, useState } from "react";
import {
  cancelStudySession,
  finishStudySession,
  startStudySession,
  type JourneyActionState,
} from "@/app/actions/journey";

function Feedback({ state }: { state: JourneyActionState }) {
  if (!state) return null;
  return (
    <div className={`alert ${state.error ? "alert-danger" : "alert-success"} mt-3`} aria-live="polite">
      <span>{state.error ? "⚠️" : "✅"}</span>
      <div>{state.error ?? state.success}</div>
    </div>
  );
}

export function StudySessionStartForm({
  goals,
  initialGoalId,
}: {
  goals: { id: string; titulo: string; duracao_minutos: number | null }[];
  initialGoalId?: string;
}) {
  const selected = goals.find((goal) => goal.id === initialGoalId);
  const [state, formAction, pending] = useActionState<JourneyActionState, FormData>(startStudySession, undefined);
  return (
    <form action={formAction}>
      <div className="form-group">
        <label htmlFor="session-goal">Meta relacionada (opcional)</label>
        <select id="session-goal" name="goal_id" className="form-control" defaultValue={initialGoalId ?? ""}>
          <option value="">Sessão independente</option>
          {goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.titulo}</option>)}
        </select>
      </div>
      <div className="form-group">
        <label htmlFor="session-content">O que você estudará?</label>
        <input
          id="session-content"
          name="conteudo"
          className="form-control"
          placeholder="Ex.: capítulo 3 e exercícios 1 a 5"
          required
        />
      </div>
      <div className="grid-3" style={{ gap: 12 }}>
        <div className="form-group">
          <label htmlFor="session-duration">Duração</label>
          <select
            id="session-duration"
            name="duracao"
            className="form-control"
            defaultValue={selected?.duracao_minutos ?? 30}
          >
            {[10, 15, 20, 25, 30, 40, 50, 60, 90].map((minutes) => (
              <option key={minutes} value={minutes}>{minutes} minutos</option>
            ))}
          </select>
        </div>
        <div className="form-group">
          <label htmlFor="session-motivation">Motivação agora</label>
          <select id="session-motivation" name="motivacao" className="form-control" defaultValue="3">
            <option value="1">1 — muito baixa</option><option value="2">2 — baixa</option>
            <option value="3">3 — média</option><option value="4">4 — boa</option><option value="5">5 — alta</option>
          </select>
        </div>
        <div className="form-group">
          <label htmlFor="session-difficulty">Dificuldade esperada</label>
          <select id="session-difficulty" name="dificuldade" className="form-control" defaultValue="3">
            <option value="1">1 — muito fácil</option><option value="2">2 — fácil</option>
            <option value="3">3 — média</option><option value="4">4 — difícil</option><option value="5">5 — muito difícil</option>
          </select>
        </div>
      </div>
      <button type="submit" className="btn btn-primary" disabled={pending}>
        {pending ? "Iniciando…" : "▶️ Começar sessão guiada"}
      </button>
      <Feedback state={state} />
    </form>
  );
}

function formatClock(seconds: number) {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

export function StudySessionTimer({
  sessionId,
  startedAt,
  durationMinutes,
}: {
  sessionId: string;
  startedAt: string;
  durationMinutes: number;
}) {
  const [remaining, setRemaining] = useState(durationMinutes * 60);
  const [state, formAction, pending] = useActionState<JourneyActionState, FormData>(finishStudySession, undefined);

  useEffect(() => {
    const recalculate = () => {
      const elapsed = Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000);
      setRemaining(Math.max(0, durationMinutes * 60 - elapsed));
    };
    recalculate();
    const timer = window.setInterval(recalculate, 1000);
    return () => window.clearInterval(timer);
  }, [durationMinutes, startedAt]);

  return (
    <>
      <div className={`session-timer ${remaining === 0 ? "is-done" : ""}`} aria-live="polite">
        <span className="session-timer-label">{remaining === 0 ? "Tempo planejado concluído" : "Tempo restante"}</span>
        <strong>{formatClock(remaining)}</strong>
        <span className="text-xs text-muted">O registro continua aberto mesmo quando o tempo chegar a zero.</span>
      </div>

      <form action={formAction} className="session-reflection-form">
        <input type="hidden" name="session_id" value={sessionId} />
        <div className="reflection-step">
          <span>1</span>
          <div className="form-group">
            <label htmlFor="retrieval">Sem consultar: o que você consegue explicar ou resolver agora?</label>
            <textarea id="retrieval" name="recuperacao" className="form-control" rows={4} required />
            <p className="text-xs text-muted">Tente recuperar primeiro; confira o material somente depois.</p>
          </div>
        </div>
        <div className="reflection-step">
          <span>2</span>
          <div className="form-group">
            <label htmlFor="learned">O que você aprendeu nesta sessão?</label>
            <textarea id="learned" name="aprendeu" className="form-control" rows={3} required />
          </div>
        </div>
        <div className="reflection-step">
          <span>3</span>
          <div className="grid-2" style={{ gap: 12 }}>
            <div className="form-group">
              <label htmlFor="doubt">O que ainda não ficou claro?</label>
              <textarea id="doubt" name="duvida" className="form-control" rows={2} />
            </div>
            <div className="form-group">
              <label htmlFor="next-step">Qual será o próximo passo?</label>
              <textarea id="next-step" name="proximo_passo" className="form-control" rows={2} />
            </div>
          </div>
        </div>
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Concluindo…" : "✅ Concluir e registrar reflexão"}
        </button>
        <Feedback state={state} />
      </form>

      <form action={cancelStudySession} className="mt-3">
        <input type="hidden" name="session_id" value={sessionId} />
        <button type="submit" className="btn btn-secondary btn-sm">Cancelar sessão</button>
      </form>
    </>
  );
}
