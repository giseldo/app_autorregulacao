"use client";

import { useActionState, useState } from "react";
import { addCheckin, closeGoal, createGoal, type GoalActionState } from "@/app/actions/goals";

function Feedback({ state }: { state: GoalActionState }) {
  if (!state) return null;
  return (
    <div className={`alert ${state.error ? "alert-danger" : "alert-success"} mt-3`}>
      <span>{state.error ? "⚠️" : "✅"}</span>
      <div>{state.error ?? state.success}</div>
    </div>
  );
}

export function CreateGoalForm({
  construtos,
  recomendacoes,
  inicial,
}: {
  construtos: { constructo: string; label: string; icon: string }[];
  /** Sugestões recebidas, para a meta poder nascer ligada a uma delas. */
  recomendacoes: { id: string; title: string; constructo: string | null }[];
  /** Valores pré-preenchidos (ex.: sugestão da IA). O pai remonta o form via
   * `key` quando eles mudam — defaultValue só é lido na primeira renderização. */
  inicial?: { titulo?: string; detalhe?: string; constructo?: string };
}) {
  const [state, formAction, pending] = useActionState<GoalActionState, FormData>(createGoal, undefined);

  return (
    <form action={formAction}>
      <div className="form-group">
        <label htmlFor="titulo">O que você vai fazer?</label>
        <input
          id="titulo"
          name="titulo"
          className="form-control"
          placeholder="Ex: estudar 40 minutos por dia, de segunda a quinta"
          defaultValue={inicial?.titulo}
          required
        />
      </div>

      <div className="form-group">
        <label htmlFor="detalhe">Como (opcional)</label>
        <textarea
          id="detalhe"
          name="detalhe"
          className="form-control"
          rows={2}
          placeholder="Ex: sempre depois do almoço, na biblioteca, com o celular no silencioso"
          defaultValue={inicial?.detalhe}
        />
      </div>

      <div className="grid-3" style={{ gap: 12 }}>
        <div className="form-group">
          <label htmlFor="prazo">Até quando (opcional)</label>
          <input id="prazo" name="prazo" type="date" className="form-control" />
        </div>
        <div className="form-group">
          <label htmlFor="constructo">O que quer melhorar (opcional)</label>
          <select id="constructo" name="constructo" className="form-control" defaultValue={inicial?.constructo ?? ""}>
            <option value="">—</option>
            {construtos.map((c) => (
              <option key={c.constructo} value={c.constructo}>
                {c.icon} {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="form-group">
          <label htmlFor="recommendation_id">A partir de uma sugestão (opcional)</label>
          <select id="recommendation_id" name="recommendation_id" className="form-control" defaultValue="">
            <option value="">—</option>
            {recomendacoes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <button type="submit" className="btn btn-primary" disabled={pending}>
        {pending ? "Criando…" : "🎯 Criar meta"}
      </button>
      <Feedback state={state} />
    </form>
  );
}

export function CheckinForm({ goalId }: { goalId: string }) {
  const [state, formAction, pending] = useActionState<GoalActionState, FormData>(addCheckin, undefined);
  const [aberto, setAberto] = useState(false);

  if (!aberto) {
    return (
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAberto(true)}>
        ✍️ Registrar como foi
      </button>
    );
  }

  return (
    <form action={formAction}>
      <input type="hidden" name="goal_id" value={goalId} />
      <div className="form-group" style={{ marginBottom: 8 }}>
        <label htmlFor={`comentario-${goalId}`}>Como foi desde a última vez?</label>
        <input
          id={`comentario-${goalId}`}
          name="comentario"
          className="form-control"
          placeholder="Opcional: o que ajudou ou o que atrapalhou"
        />
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" name="cumpriu" value="sim" className="btn btn-primary btn-sm" disabled={pending}>
          ✅ Cumpri
        </button>
        <button type="submit" name="cumpriu" value="nao" className="btn btn-secondary btn-sm" disabled={pending}>
          ❌ Não consegui
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAberto(false)}>
          Cancelar
        </button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function CloseGoalButtons({ goalId }: { goalId: string }) {
  const [state, formAction, pending] = useActionState<GoalActionState, FormData>(closeGoal, undefined);

  return (
    <form action={formAction} className="flex items-center gap-3">
      <input type="hidden" name="goal_id" value={goalId} />
      <button type="submit" name="status" value="concluida" className="btn btn-secondary btn-sm" disabled={pending}>
        🎉 Concluí
      </button>
      <button type="submit" name="status" value="abandonada" className="btn btn-secondary btn-sm" disabled={pending}>
        Encerrar
      </button>
      {state?.error && (
        <span className="text-xs" style={{ color: "var(--danger)" }}>
          {state.error}
        </span>
      )}
    </form>
  );
}
