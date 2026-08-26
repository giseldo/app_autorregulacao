"use client";

import { useActionState } from "react";
import {
  gradeAllClassroomSubmissions,
  gradeMissingClassroomSubmissionsZero,
  type ActionState,
} from "@/app/actions/professor";

export function ClassroomBulkGradeButton() {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    gradeAllClassroomSubmissions,
    undefined
  );
  const [zeroState, zeroFormAction, zeroPending] = useActionState<ActionState, FormData>(
    gradeMissingClassroomSubmissionsZero,
    undefined
  );

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <form
        action={formAction}
        onSubmit={(event) => {
          const confirmou = window.confirm(
            "Esta ação vai substituir as notas de TODAS as atividades publicadas para TODOS os alunos: 100 para entregue e 0 para não entregue, e depois devolver os trabalhos. Deseja continuar?"
          );
          if (!confirmou) event.preventDefault();
        }}
      >
        <button type="submit" className="btn btn-primary" disabled={pending || zeroPending}>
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

      <form
        action={zeroFormAction}
        onSubmit={(event) => {
          const confirmou = window.confirm(
            "Esta ação vai atribuir nota 0 a todas as atividades não entregues de todos os alunos. As atividades entregues não serão alteradas. Deseja continuar?"
          );
          if (!confirmou) event.preventDefault();
        }}
      >
        <button type="submit" className="btn btn-secondary" disabled={pending || zeroPending}>
          {zeroPending ? "Atribuindo notas 0…" : "Atribuir 0 às não entregues"}
        </button>
        {zeroState?.error && (
          <div className="alert alert-danger mt-3">
            <span>⚠️</span>
            <div>{zeroState.error}</div>
          </div>
        )}
        {zeroState?.success && (
          <div className="alert alert-success mt-3">
            <span>✅</span>
            <div>{zeroState.success}</div>
          </div>
        )}
      </form>
    </div>
  );
}
