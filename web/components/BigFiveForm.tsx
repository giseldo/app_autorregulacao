"use client";

import { startTransition, useActionState, useEffect, useMemo, useRef, useState } from "react";
import { submitBigFiveApplication, type BigFiveFormState } from "@/app/actions/bigfive";
import { ALL_CONSTRUCTS, type ConstructDef } from "@/lib/bigfive";
import type { BigFiveQuestion } from "@/lib/supabase/types";

const SCALE = [1, 2, 3, 4, 5];
const DRAFT_KEY = "neoava-bigfive-rascunho-v1";

function groupByConstruct(questions: BigFiveQuestion[]) {
  const map = new Map<string, BigFiveQuestion[]>();
  for (const q of questions) {
    const list = map.get(q.constructo) ?? [];
    list.push(q);
    map.set(q.constructo, list);
  }
  return map;
}

function Section({
  title,
  constructs,
  grouped,
  answers,
  onPick,
}: {
  title: string;
  constructs: ConstructDef[];
  grouped: Map<string, BigFiveQuestion[]>;
  answers: Record<string, number>;
  onPick: (id: string, v: number) => void;
}) {
  return (
    <div className="card mb-4">
      <div className="card-header">
        <h3>{title}</h3>
        <span className="text-xs text-muted">1 = Discordo totalmente · 5 = Concordo totalmente</span>
      </div>
      <div className="card-body">
        {constructs.map((c) => {
          const questions = grouped.get(c.constructo) ?? [];
          if (questions.length === 0) return null;
          return (
            <div key={c.constructo} className="mb-6">
              <div className="construct-header" style={{ marginBottom: 4 }}>
                <div className="construct-name">
                  {c.icon} {c.label}
                </div>
              </div>
              <div className="text-xs text-muted mb-3">{c.help}</div>
              {questions.map((q) => (
                <div key={q.id_questao} className="construct-item">
                  <div className="text-sm" style={{ marginBottom: 6 }}>
                    {q.dsc_questao}
                  </div>
                  <div className="likert-scale">
                    {SCALE.map((v) => (
                      <button
                        key={v}
                        type="button"
                        className={`likert-btn ${answers[q.id_questao] === v ? "selected" : ""}`}
                        onClick={() => onPick(q.id_questao, v)}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                  <div className="likert-labels">
                    <span>Discordo totalmente</span>
                    <span>Concordo totalmente</span>
                  </div>
                  <input type="hidden" name={`bf_${q.id_questao}`} value={answers[q.id_questao] ?? ""} />
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function BigFiveForm({ questions }: { questions: BigFiveQuestion[] }) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [restaurado, setRestaurado] = useState(false);
  const carregou = useRef(false);
  const [state, formAction, pending] = useActionState<BigFiveFormState, FormData>(
    submitBigFiveApplication,
    undefined
  );

  const grouped = useMemo(() => groupByConstruct(questions), [questions]);
  const totalRespondidas = Object.keys(answers).length;
  const completo = totalRespondidas === questions.length;

  useEffect(() => {
    const validas = new Set(questions.map((q) => q.id_questao));
    try {
      const bruto = window.localStorage.getItem(DRAFT_KEY);
      if (bruto) {
        const salvo = JSON.parse(bruto) as Record<string, unknown>;
        const limpo: Record<string, number> = {};
        for (const [id, v] of Object.entries(salvo)) {
          if (validas.has(id) && typeof v === "number" && v >= 1 && v <= 5) limpo[id] = v;
        }
        if (Object.keys(limpo).length > 0) {
          startTransition(() => {
            setAnswers(limpo);
            setRestaurado(true);
          });
        }
      }
    } catch { /* localStorage indisponível */ }
    carregou.current = true;
  }, [questions]);

  useEffect(() => {
    if (!carregou.current) return;
    try {
      if (Object.keys(answers).length === 0) window.localStorage.removeItem(DRAFT_KEY);
      else window.localStorage.setItem(DRAFT_KEY, JSON.stringify(answers));
    } catch { /* sem localStorage */ }
  }, [answers]);

  function onPick(id: string, v: number) {
    setAnswers((prev) => ({ ...prev, [id]: v }));
  }

  function preencherParaTeste() {
    setAnswers(Object.fromEntries(questions.map((q, i) => [q.id_questao, (i % SCALE.length) + 1])));
    setRestaurado(false);
  }

  function limparRascunho() {
    setAnswers({});
    setRestaurado(false);
    try { window.localStorage.removeItem(DRAFT_KEY); } catch { /* idem */ }
  }

  return (
    <form
      action={formAction}
      onSubmit={() => {
        try { window.localStorage.removeItem(DRAFT_KEY); } catch { /* idem */ }
      }}
    >
      <div className="alert alert-info">
        <span>💡</span>
        <div className="flex items-center justify-between gap-3" style={{ width: "100%", flexWrap: "wrap" }}>
          <span style={{ flex: "1 1 560px" }}>
            Responda as {questions.length} afirmações com sinceridade — não existem respostas certas ou
            erradas. Você pode responder mais de uma vez ao longo do período.
          </span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={preencherParaTeste}>
            🧪 Preencher automaticamente (teste)
          </button>
        </div>
      </div>

      {restaurado && (
        <div className="alert alert-success">
          <span>💾</span>
          <div className="flex items-center justify-between gap-3" style={{ width: "100%", flexWrap: "wrap" }}>
            <span>
              Recuperamos o que você já havia respondido neste navegador ({totalRespondidas}/{questions.length}).
            </span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={limparRascunho}>
              Começar do zero
            </button>
          </div>
        </div>
      )}

      <div className="card mb-4">
        <div className="card-body">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="label">Rótulo desta aplicação (opcional)</label>
            <input
              id="label"
              name="label"
              className="form-control"
              placeholder="Ex: Início do semestre"
            />
          </div>
        </div>
      </div>

      <Section
        title="Perfil de Personalidade — Big Five"
        constructs={ALL_CONSTRUCTS.filter((c) => grouped.has(c.constructo))}
        grouped={grouped}
        answers={answers}
        onPick={onPick}
      />

      {state?.error && (
        <div className="alert alert-danger">
          <span>⚠️</span>
          <div>{state.error}</div>
        </div>
      )}

      <div className="flex items-center gap-3">
        <button type="submit" className="btn btn-primary" disabled={!completo || pending}>
          {pending ? "Enviando…" : "💾 Enviar respostas"}
        </button>
        <span className="text-sm text-muted">
          {totalRespondidas}/{questions.length} respondidas
        </span>
        <div className="progress-bar" style={{ flex: 1, maxWidth: 220 }}>
          <div
            className="progress-fill"
            style={{ width: `${(totalRespondidas / Math.max(1, questions.length)) * 100}%` }}
          />
        </div>
      </div>
    </form>
  );
}
