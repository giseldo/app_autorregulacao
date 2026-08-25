"use client";

import { useActionState, useState } from "react";
import {
  closeChallenge,
  createRecommendedChallenge,
  type JourneyActionState,
} from "@/app/actions/journey";

function Feedback({ state }: { state: JourneyActionState }) {
  if (!state) return null;
  return (
    <div className={`alert ${state.error ? "alert-danger" : "alert-success"} mt-3`} aria-live="polite">
      <span>{state.error ? "⚠️" : "✅"}</span><div>{state.error ?? state.success}</div>
    </div>
  );
}

export function CreateChallengeButton({ recommendationId }: { recommendationId?: string }) {
  const [state, formAction, pending] = useActionState<JourneyActionState, FormData>(
    createRecommendedChallenge,
    undefined
  );
  return (
    <form action={formAction}>
      {recommendationId && <input type="hidden" name="recommendation_id" value={recommendationId} />}
      <button type="submit" className="btn btn-secondary btn-sm" disabled={pending}>
        {pending ? "Preparando…" : recommendationId ? "🧪 Transformar em desafio" : "🧪 Criar meu desafio recomendado"}
      </button>
      <Feedback state={state} />
    </form>
  );
}

export function CloseChallengeForm({ challengeId }: { challengeId: string }) {
  const [state, formAction, pending] = useActionState<JourneyActionState, FormData>(closeChallenge, undefined);
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen(true)}>
        ✍️ Registrar resultado
      </button>
    );
  }
  return (
    <form action={formAction} className="challenge-reflection-form">
      <input type="hidden" name="challenge_id" value={challengeId} />
      <div className="form-group">
        <label htmlFor={`challenge-reflection-${challengeId}`}>O que mudou quando você testou esta estratégia?</label>
        <textarea
          id={`challenge-reflection-${challengeId}`}
          name="reflexao"
          className="form-control"
          rows={3}
          placeholder="O que ajudou, o que dificultou e se vale repetir"
        />
      </div>
      <div className="flex gap-3 items-center">
        <button type="submit" name="status" value="concluida" className="btn btn-primary btn-sm" disabled={pending}>
          ✅ Concluir desafio
        </button>
        <button type="submit" name="status" value="ignorada" className="btn btn-secondary btn-sm" disabled={pending}>
          Encerrar sem concluir
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen(false)}>Fechar</button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

