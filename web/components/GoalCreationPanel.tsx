"use client";

import { useState, useTransition } from "react";
import { suggestGoal, type GoalSuggestion } from "@/app/actions/goals";
import { CreateGoalForm } from "@/components/GoalForms";

type Inicial = { titulo?: string; detalhe?: string; constructo?: string };

/**
 * Painel "Nova meta": botão de recomendação com IA em cima do formulário. A
 * recomendação aceita preenche os campos (remontando o form via key, porque
 * defaultValue não re-renderiza), e o aluno ajusta/cria — a meta continua
 * sendo decisão dele, a IA só quebra a página em branco.
 */
export function GoalCreationPanel({
  construtos,
  recomendacoes,
}: {
  construtos: { constructo: string; label: string; icon: string }[];
  recomendacoes: { id: string; title: string; constructo: string | null }[];
}) {
  const [inicial, setInicial] = useState<Inicial>({});
  const [versao, setVersao] = useState(0);
  const [estado, setEstado] = useState<GoalSuggestion | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <>
      <div className="flex items-center gap-3 mb-3" style={{ flexWrap: "wrap" }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              setEstado(null);
              const r = await suggestGoal();
              setEstado(r);
              if (!r.error && r.titulo) {
                setInicial({ titulo: r.titulo, detalhe: r.detalhe, constructo: r.constructo });
                setVersao((v) => v + 1);
              }
            })
          }
        >
          {pending ? "✨ Pensando…" : "✨ Sugerir meta para mim"}
        </button>
        {estado && !estado.error && estado.constructoLabel && (
          <span className="rec-tag">mirando: {estado.constructoLabel}</span>
        )}
      </div>

      {estado?.error && (
        <div className="alert alert-warning mb-3">
          <span>⚠️</span>
          <div>{estado.error}</div>
        </div>
      )}
      {estado && !estado.error && (
        <p className="text-xs text-muted mb-3">
          Recomendação colocada no formulário abaixo — revise e ajuste como quiser antes de criar.
        </p>
      )}

      <CreateGoalForm key={versao} construtos={construtos} recomendacoes={recomendacoes} inicial={inicial} />
    </>
  );
}
