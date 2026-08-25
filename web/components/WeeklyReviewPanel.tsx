"use client";

import { useActionState, useState, useTransition } from "react";
import {
  generateWeeklyReview,
  saveWeeklyReflection,
  type JourneyActionState,
} from "@/app/actions/journey";
import type { WeeklyReview } from "@/lib/supabase/types";

function Feedback({ state }: { state: JourneyActionState }) {
  if (!state) return null;
  return (
    <div className={`alert ${state.error ? "alert-danger" : "alert-success"} mt-3`} aria-live="polite">
      <span>{state.error ? "⚠️" : "✅"}</span><div>{state.error ?? state.success}</div>
    </div>
  );
}

export function WeeklyReviewPanel({ review }: { review: WeeklyReview | null }) {
  const [generateState, setGenerateState] = useState<JourneyActionState>();
  const [generating, startTransition] = useTransition();
  const [reflectionState, reflectionAction, saving] = useActionState<JourneyActionState, FormData>(
    saveWeeklyReflection,
    undefined
  );

  if (!review) {
    return (
      <div className="weekly-review-empty">
        <div className="weekly-review-icon">✨</div>
        <div>
          <h3>Revisão semanal com IA</h3>
          <p>
            O assistente usa somente seus registros agregados — sessões, metas e desafios — para reconhecer padrões
            e sugerir um ajuste pequeno.
          </p>
          <button
            type="button"
            className="btn btn-primary mt-3"
            disabled={generating}
            onClick={() => startTransition(async () => setGenerateState(await generateWeeklyReview()))}
          >
            {generating ? "✨ Analisando sua semana…" : "✨ Gerar minha revisão da semana"}
          </button>
          <Feedback state={generateState} />
        </div>
      </div>
    );
  }

  return (
    <div className="weekly-review-content">
      <div className="ai-review-text">
        <span className="rec-tag">✨ revisão personalizada</span>
        {review.resumo_ia.split(/\n+/).filter(Boolean).map((paragraph, index) => <p key={index}>{paragraph}</p>)}
      </div>
      <form action={reflectionAction} className="weekly-reflection-form">
        <input type="hidden" name="review_id" value={review.id} />
        <h4>Complete com a sua própria leitura</h4>
        <div className="grid-3" style={{ gap: 12 }}>
          <div className="form-group">
            <label htmlFor="review-worked">O que funcionou?</label>
            <textarea id="review-worked" name="funcionou" className="form-control" rows={3} defaultValue={review.funcionou ?? ""} />
          </div>
          <div className="form-group">
            <label htmlFor="review-obstacle">O que atrapalhou?</label>
            <textarea id="review-obstacle" name="obstaculo" className="form-control" rows={3} defaultValue={review.obstaculo ?? ""} />
          </div>
          <div className="form-group">
            <label htmlFor="review-adjustment">Qual será o ajuste?</label>
            <textarea id="review-adjustment" name="proximo_ajuste" className="form-control" rows={3} defaultValue={review.proximo_ajuste ?? ""} />
          </div>
        </div>
        <button type="submit" className="btn btn-secondary btn-sm" disabled={saving}>
          {saving ? "Salvando…" : "Salvar minha reflexão"}
        </button>
        <Feedback state={reflectionState} />
      </form>
    </div>
  );
}

