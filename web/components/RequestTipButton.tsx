"use client";

import { useState, useTransition } from "react";
import { requestTip, type TipRequestState } from "@/app/actions/aluno";

/**
 * Botão de recomendação sob demanda: o aluno solicita uma recomendação em vez de esperar o
 * professor ou o cron. A escolha do tema acontece no servidor (requestTip);
 * aqui só há estado de botão e a mensagem de resultado.
 */
export function RequestTipButton() {
  const [resultado, setResultado] = useState<TipRequestState>(undefined);
  const [pending, startTransition] = useTransition();

  return (
    <div className="card mb-4">
      <div className="card-body">
        <div className="flex items-center gap-3" style={{ flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                setResultado(undefined);
                setResultado(await requestTip());
              })
            }
          >
            {pending ? "Procurando…" : "💡 Pedir uma recomendação agora"}
          </button>
          <span className="text-xs text-muted">
            A recomendação mira o construto mais abaixo do limite no seu questionário mais recente.
          </span>
        </div>

        {resultado?.error && (
          <div className="alert alert-danger mt-3">
            <span>⚠️</span>
            <div>{resultado.error}</div>
          </div>
        )}
        {resultado?.success && (
          <div className="alert alert-success mt-3">
            <span>✅</span>
            <div>{resultado.success}</div>
          </div>
        )}
      </div>
    </div>
  );
}
