"use client";

import { useActionState } from "react";
import { publishEvaluationReminder, type ActionState } from "@/app/actions/professor";

/** Cobra, pelo Classroom, quem recebeu recomendação e ainda não avaliou.
 * Material individual: só quem está devendo recebe. */
export function EvaluationReminderButton() {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    publishEvaluationReminder,
    undefined
  );

  return (
    <form action={formAction}>
      <button type="submit" className="btn btn-secondary btn-sm" disabled={pending}>
        {pending ? "Publicando…" : "🔔 Lembrar quem não avaliou"}
      </button>
      {state && (
        <div className={`alert ${state.error ? "alert-danger" : "alert-success"} mt-3`}>
          <span>{state.error ? "⚠️" : "✅"}</span>
          <div>{state.error ?? state.success}</div>
        </div>
      )}
    </form>
  );
}
