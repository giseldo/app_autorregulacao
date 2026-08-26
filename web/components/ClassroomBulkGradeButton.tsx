"use client";

import { useActionState } from "react";
import { gradeAllClassroomSubmissions, type ActionState } from "@/app/actions/professor";

export function ClassroomBulkGradeButton() {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    gradeAllClassroomSubmissions,
    undefined
  );

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        const confirmou = window.confirm(
          "Esta ação vai substituir as notas de TODAS as atividades publicadas para TODOS os alunos: 100 para entregue e 0 para não entregue, e depois devolver os trabalhos. Deseja continuar?"
        );
        if (!confirmou) event.preventDefault();
      }}
    >
      <button type="submit" className="btn btn-primary" disabled={pending}>
        {pending ? "Corrigindo e devolvendo…" : "✅ Corrigir e devolver tudo"}
      </button>
      {state?.error && (
        <div className="alert alert-danger mt-3">
          <span>⚠️</span>
          <div>{state.error}</div>
        </div>
      )}
      {state?.success && (
        <div className="alert alert-success mt-3">
          <span>✅</span>
          <div>{state.success}</div>
        </div>
      )}
    </form>
  );
}
