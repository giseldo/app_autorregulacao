"use client";

import { useActionState } from "react";
import { closeRound, createRound, publishRoundInvite, type ActionState } from "@/app/actions/professor";

function Feedback({ state }: { state: ActionState }) {
  if (!state) return null;
  return (
    <div className={`alert ${state.error ? "alert-danger" : "alert-success"} mt-3`}>
      <span>{state.error ? "⚠️" : "✅"}</span>
      <div>{state.error ?? state.success}</div>
    </div>
  );
}

export function CreateRoundForm({ bloqueada }: { bloqueada: boolean }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(createRound, undefined);

  return (
    <form action={formAction}>
      <div className="grid-3" style={{ gap: 12 }}>
        <div className="form-group">
          <label htmlFor="round">Tipo</label>
          <select id="round" name="round" className="form-control" defaultValue="pre">
            <option value="pre">Pré-teste</option>
            <option value="pos">Pós-teste</option>
            <option value="extra">3ª aplicação</option>
          </select>
        </div>
        <div className="form-group">
          <label htmlFor="name">Nome da rodada</label>
          <input id="name" name="name" className="form-control" placeholder="Ex: Pré-teste — 2026.1" required />
        </div>
        <div className="form-group">
          <label htmlFor="closes_at">Fecha em (opcional)</label>
          <input id="closes_at" name="closes_at" type="datetime-local" className="form-control" />
        </div>
      </div>

      <button type="submit" className="btn btn-primary" disabled={pending || bloqueada}>
        {pending ? "Abrindo…" : "📣 Abrir rodada"}
      </button>
      {bloqueada && (
        <p className="text-xs text-muted mt-3">
          Já existe uma rodada aberta. Feche-a abaixo antes de abrir outra — com duas janelas abertas ao mesmo
          tempo, não dá para saber em qual rodada cai a resposta do aluno.
        </p>
      )}
      <Feedback state={state} />
    </form>
  );
}

export function CloseRoundButton({ roundId }: { roundId: string }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(closeRound, undefined);

  return (
    <form action={formAction} style={{ display: "inline" }}>
      <input type="hidden" name="round_id" value={roundId} />
      <button type="submit" className="btn btn-secondary btn-sm" disabled={pending}>
        {pending ? "Fechando…" : "🔒 Fechar rodada"}
      </button>
      {state?.error && (
        <span className="text-xs" style={{ color: "var(--danger)" }}>
          {" "}
          {state.error}
        </span>
      )}
    </form>
  );
}

/** `apenasFaltantes` publica o material só para quem ainda não respondeu
 * (material individual no Classroom), em vez de avisar a turma toda de novo. */
export function PublishInviteButton({
  roundId,
  apenasFaltantes = false,
}: {
  roundId: string;
  apenasFaltantes?: boolean;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(publishRoundInvite, undefined);

  return (
    <form action={formAction} style={{ display: "inline" }}>
      <input type="hidden" name="round_id" value={roundId} />
      {apenasFaltantes && <input type="hidden" name="apenas_faltantes" value="1" />}
      <button type="submit" className="btn btn-secondary btn-sm" disabled={pending}>
        {pending
          ? "Publicando…"
          : apenasFaltantes
            ? "🔔 Lembrar quem falta"
            : "📢 Convidar a turma no Classroom"}
      </button>
      {state && (
        <span className="text-xs" style={{ color: state.error ? "var(--danger)" : "var(--secondary)" }}>
          {" "}
          {state.error ?? state.success}
        </span>
      )}
    </form>
  );
}
