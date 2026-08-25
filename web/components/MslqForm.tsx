"use client";

import { startTransition, useActionState, useEffect, useMemo, useRef, useState } from "react";
import { submitMslqApplication, type MslqFormState } from "@/app/actions/mslq";
import { ALL_CONSTRUCTS, type ConstructDef } from "@/lib/mslq";
import type { MslqQuestion } from "@/lib/supabase/types";

const SCALE = [1, 2, 3, 4, 5, 6, 7];

// Rascunho local: são 34 itens em uma tela só, e até aqui fechar a aba (ou um
// refresh sem querer) zerava tudo — o que, numa coleta de pesquisa, vira
// abandono. Fica só no navegador do aluno; nada é enviado ao servidor antes de
// ele clicar em enviar.
const DRAFT_KEY = "neoava-mslq-rascunho-v1";

function groupByConstruct(questions: MslqQuestion[]) {
  const map = new Map<string, MslqQuestion[]>();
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
  grouped: Map<string, MslqQuestion[]>;
  answers: Record<string, number>;
  onPick: (id: string, v: number) => void;
}) {
  return (
    <div className="card mb-4">
      <div className="card-header">
        <h3>{title}</h3>
        <span className="text-xs text-muted">1 = Discordo totalmente · 7 = Concordo totalmente</span>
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
                  <input type="hidden" name={`q_${q.id_questao}`} value={answers[q.id_questao] ?? ""} />
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function MslqForm({ questions }: { questions: MslqQuestion[] }) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [restaurado, setRestaurado] = useState(false);
  const carregou = useRef(false);
  const [state, formAction, pending] = useActionState<MslqFormState, FormData>(
    submitMslqApplication,
    undefined
  );

  const grouped = useMemo(() => groupByConstruct(questions), [questions]);

  const totalRespondidas = Object.keys(answers).length;
  const completo = totalRespondidas === questions.length;

  // Restaura o rascunho uma única vez, na montagem (localStorage não existe no
  // servidor, então não dá para fazer isso no estado inicial sem quebrar a
  // hidratação). Respostas de perguntas que não existem mais são descartadas.
  useEffect(() => {
    const validas = new Set(questions.map((q) => q.id_questao));
    try {
      const bruto = window.localStorage.getItem(DRAFT_KEY);
      if (bruto) {
        const salvo = JSON.parse(bruto) as Record<string, unknown>;
        const limpo: Record<string, number> = {};
        for (const [id, v] of Object.entries(salvo)) {
          if (validas.has(id) && typeof v === "number" && v >= 1 && v <= 7) limpo[id] = v;
        }
        if (Object.keys(limpo).length > 0) {
          // startTransition: a restauração é uma atualização não urgente e
          // fora do render, o que evita o cascateamento que o lint aponta em
          // setState síncrono dentro de efeito.
          startTransition(() => {
            setAnswers(limpo);
            setRestaurado(true);
          });
        }
      }
    } catch {
      // Rascunho corrompido ou localStorage bloqueado: começa em branco.
    }
    carregou.current = true;
  }, [questions]);

  // Salva a cada clique. Só depois da restauração, para não gravar o estado
  // vazio por cima do rascunho salvo.
  useEffect(() => {
    if (!carregou.current) return;
    try {
      if (Object.keys(answers).length === 0) window.localStorage.removeItem(DRAFT_KEY);
      else window.localStorage.setItem(DRAFT_KEY, JSON.stringify(answers));
    } catch {
      // Sem localStorage (aba anônima, cota cheia): o formulário segue normal.
    }
  }, [answers]);

  function onPick(id: string, v: number) {
    setAnswers((prev) => ({ ...prev, [id]: v }));
  }

  function preencherParaTeste() {
    const respostasDeTeste = Object.fromEntries(
      questions.map((question, index) => [question.id_questao, (index % SCALE.length) + 1])
    );
    setAnswers(respostasDeTeste);
    setRestaurado(false);
  }

  function limparRascunho() {
    setAnswers({});
    setRestaurado(false);
    try {
      window.localStorage.removeItem(DRAFT_KEY);
    } catch {
      // idem
    }
  }

  return (
    <form
      action={formAction}
      onSubmit={() => {
        // O envio bem-sucedido redireciona para o histórico, então este é o
        // último momento em que dá para descartar o rascunho.
        try {
          window.localStorage.removeItem(DRAFT_KEY);
        } catch {
          // idem
        }
      }}
    >
      <div className="alert alert-info">
        <span>💡</span>
        <div className="flex items-center justify-between gap-3" style={{ width: "100%", flexWrap: "wrap" }}>
          <span style={{ flex: "1 1 560px" }}>
            Responda as {questions.length} perguntas com sinceridade — não existem respostas certas ou
            erradas. Você pode responder este questionário mais de uma vez ao longo do período (por
            exemplo, antes e depois de receber uma recomendação do professor).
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
              Recuperamos o que você já tinha respondido neste navegador ({totalRespondidas}/{questions.length}).
              Continue de onde parou.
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
              placeholder="Ex: Antes da recomendação de gestão do tempo"
            />
          </div>
        </div>
      </div>

      <Section
        title="Perfil de Autorregulação da Aprendizagem"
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
