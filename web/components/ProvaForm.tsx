"use client";

import { useActionState, useState } from "react";
import { submitProva, type ProvaFormState } from "@/app/actions/provas";
import type { ProvaQuestao, Disciplina } from "@/lib/provas";
import { DISCIPLINA_LABEL, DISCIPLINA_ICON } from "@/lib/provas";

const ALTERNATIVAS = ["A", "B", "C", "D"] as const;
const DRAFT_PREFIX = "neoava-prova-v1-";

function draftKey(disciplina: Disciplina) {
  return DRAFT_PREFIX + disciplina;
}

export function ProvaForm({ questoes, disciplina }: { questoes: ProvaQuestao[]; disciplina: Disciplina }) {
  const [respostas, setRespostas] = useState<Record<number, string>>(() => {
    try {
      const bruto = window.localStorage.getItem(draftKey(disciplina));
      if (bruto) {
        const salvo = JSON.parse(bruto) as Record<string, unknown>;
        const ids = new Set(questoes.map((q) => q.id));
        const limpo: Record<number, string> = {};
        for (const [idStr, v] of Object.entries(salvo)) {
          const id = Number(idStr);
          if (ids.has(id) && typeof v === "string" && ALTERNATIVAS.includes(v as typeof ALTERNATIVAS[number])) {
            limpo[id] = v;
          }
        }
        return limpo;
      }
    } catch { /* sem localStorage */ }
    return {};
  });

  const [state, formAction, pending] = useActionState<ProvaFormState, FormData>(
    submitProva,
    undefined
  );

  const totalRespondidas = Object.keys(respostas).length;
  const completo = totalRespondidas === questoes.length;

  function escolher(id: number, alt: string) {
    setRespostas((prev) => {
      const next = { ...prev, [id]: alt };
      try { window.localStorage.setItem(draftKey(disciplina), JSON.stringify(next)); } catch { /* idem */ }
      return next;
    });
  }

  function preencherTeste() {
    const mock: Record<number, string> = {};
    questoes.forEach((q, i) => { mock[q.id] = ALTERNATIVAS[i % 4]; });
    setRespostas(mock);
    try { window.localStorage.setItem(draftKey(disciplina), JSON.stringify(mock)); } catch { /* idem */ }
  }

  return (
    <form
      action={formAction}
      onSubmit={() => {
        try { window.localStorage.removeItem(draftKey(disciplina)); } catch { /* idem */ }
      }}
    >
      <input type="hidden" name="disciplina" value={disciplina} />

      <div className="alert alert-info">
        <span>{DISCIPLINA_ICON[disciplina]}</span>
        <div className="flex items-center justify-between gap-3" style={{ width: "100%", flexWrap: "wrap" }}>
          <span style={{ flex: "1 1 560px" }}>
            Prova de <strong>{DISCIPLINA_LABEL[disciplina]}</strong> — {questoes.length} questões de múltipla
            escolha (A, B, C, D). Selecione a alternativa correta em cada questão e envie ao final.
          </span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={preencherTeste}>
            🧪 Preencher automaticamente (teste)
          </button>
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-body">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="label">Rótulo desta aplicação (opcional)</label>
            <input id="label" name="label" className="form-control" placeholder="Ex: Simulado bimestral 1" />
          </div>
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header">
          <h3>{DISCIPLINA_ICON[disciplina]} Questões de {DISCIPLINA_LABEL[disciplina]}</h3>
        </div>
        <div className="card-body">
          {questoes.map((q, idx) => (
            <div key={q.id} className="construct-item" style={{ paddingBottom: 20 }}>
              <div style={{ fontWeight: 600, marginBottom: 8 }}>
                {idx + 1}. {q.enunciado}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {ALTERNATIVAS.map((alt) => {
                  const texto = alt === "A" ? q.alt_a : alt === "B" ? q.alt_b : alt === "C" ? q.alt_c : q.alt_d;
                  const selecionada = respostas[q.id] === alt;
                  return (
                    <button
                      key={alt}
                      type="button"
                      onClick={() => escolher(q.id, alt)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "8px 12px",
                        borderRadius: 6,
                        border: selecionada ? "2px solid var(--primary)" : "1px solid var(--border)",
                        background: selecionada ? "var(--primary-light, rgba(79,70,229,.08))" : "transparent",
                        cursor: "pointer",
                        textAlign: "left",
                        fontSize: 14,
                        fontWeight: selecionada ? 600 : 400,
                        color: "var(--text)",
                        transition: "all .15s",
                      }}
                    >
                      <span
                        style={{
                          minWidth: 24,
                          height: 24,
                          borderRadius: "50%",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 12,
                          fontWeight: 700,
                          background: selecionada ? "var(--primary)" : "var(--surface-2, #f1f5f9)",
                          color: selecionada ? "#fff" : "var(--text-muted)",
                        }}
                      >
                        {alt}
                      </span>
                      {texto}
                    </button>
                  );
                })}
              </div>
              <input type="hidden" name={`q_${q.id}`} value={respostas[q.id] ?? ""} />
            </div>
          ))}
        </div>
      </div>

      {state?.error && (
        <div className="alert alert-danger">
          <span>⚠️</span>
          <div>{state.error}</div>
        </div>
      )}

      <div className="flex items-center gap-3">
        <button type="submit" className="btn btn-primary" disabled={!completo || pending}>
          {pending ? "Enviando…" : "💾 Enviar prova"}
        </button>
        <span className="text-sm text-muted">
          {totalRespondidas}/{questoes.length} respondidas
        </span>
        <div className="progress-bar" style={{ flex: 1, maxWidth: 220 }}>
          <div
            className="progress-fill"
            style={{ width: `${(totalRespondidas / Math.max(1, questoes.length)) * 100}%` }}
          />
        </div>
      </div>
    </form>
  );
}
