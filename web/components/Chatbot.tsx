"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ChatMarkdown } from "./ChatMarkdown";
import { NEO_MOOD_KEYS, NEO_MOODS, NEO_POSES, moodForReply, randomItem, type NeoMood } from "@/lib/neoMascot";

interface Message {
  role: "user" | "assistant";
  content: string;
  /** Expressão da Neo ao lado desta resposta. */
  mood?: NeoMood;
}

interface PromptMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/** Troca a expressão do botão flutuante de tempos em tempos. */
const MOOD_INTERVAL_MS = 9000;
const TIP_INTERVAL_MS = 3 * 24 * 60 * 60 * 1000;
const STUDY_TIPS = [
  "Comece pequeno: escolha uma tarefa e estude por 15 minutos sem interrupções. Depois, decida se quer continuar.",
  "Antes de estudar, escreva em uma frase o que você quer aprender. Um objetivo claro ajuda a manter o foco.",
  "Ao terminar um conteúdo, feche o material e explique com suas palavras o que entendeu. Isso fortalece a memória.",
  "Deixe na mesa apenas o que será usado na próxima tarefa. Um ambiente mais simples reduz distrações.",
  "Intercale estudo e pausa: 25 minutos de concentração e 5 de descanso já formam um ótimo começo.",
  "Se uma tarefa parecer grande, transforme-a em três passos bem pequenos e comece pelo mais fácil.",
];

function firstNameOf(name: string) {
  return name.trim().split(/\s+/)[0] || "estudante";
}

function greetingFor(role: "aluno" | "professor", profileName: string) {
  if (role === "aluno") {
    return `Oi, ${firstNameOf(profileName)}! Eu sou a Neo. Posso conversar com você e ajudar com recomendações de estudo, organização e motivação. Como posso ajudar hoje?`;
  }

  return (
    `Olá, ${firstNameOf(profileName)}! Eu sou a Neo, assistente do NeoAVA-ARA. ` +
    "Posso ajudar a interpretar os construtos de autorregulação e sugerir recomendações para seus alunos."
  );
}

function tipFor(profileId: string) {
  const day = Math.floor(Date.now() / (24 * 60 * 60 * 1000));
  const profileSeed = [...profileId].reduce((total, char) => total + char.charCodeAt(0), 0);
  return STUDY_TIPS[(day + profileSeed) % STUDY_TIPS.length];
}

export function Chatbot({
  role,
  profileId,
  profileName,
}: {
  role: "aluno" | "professor";
  profileId: string;
  profileName: string;
}) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", content: greetingFor(role, profileName), mood: "animado" },
  ]);
  // Estado inicial fixo para o HTML do servidor bater com o do cliente;
  // o sorteio só começa depois de montar.
  const [launcherMood, setLauncherMood] = useState<NeoMood>("animado");
  const [poseIndex, setPoseIndex] = useState(0);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const [lastPrompt, setLastPrompt] = useState<PromptMessage[] | null>(null);
  const [showNudge, setShowNudge] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) return;
    const timer = window.setInterval(() => {
      setLauncherMood((current) => randomItem(NEO_MOOD_KEYS, current));
    }, MOOD_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [open]);

  useEffect(() => {
    if (open) listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, open]);

  useEffect(() => {
    if (!open || lastPrompt) return;
    fetch("/api/chat")
      .then((res) => res.json())
      .then((json) => {
        if (json.systemPrompt) setLastPrompt([{ role: "system", content: json.systemPrompt }]);
      })
      .catch(() => {});
  }, [open, lastPrompt]);

  useEffect(() => {
    if (role !== "aluno") return;

    const storageKey = `neoava:neo-tip:v1:${profileId}`;
    let lastTip = 0;
    try {
      lastTip = Number(window.localStorage.getItem(storageKey)) || 0;
    } catch {
      // O chat continua funcionando quando o navegador bloqueia o armazenamento local.
    }

    if (Date.now() - lastTip < TIP_INTERVAL_MS) return;

    const timer = window.setTimeout(() => {
      const tip = tipFor(profileId);
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: `💡 Recomendação da Neo: ${tip}\n\nSe quiser, posso adaptar essa ideia à matéria que você vai estudar.`,
          mood: "determinado",
        },
      ]);
      setShowNudge(true);
      setLauncherMood("determinado");
      try {
        window.localStorage.setItem(storageKey, String(Date.now()));
      } catch {
        // Sem persistência, a recomendação desta sessão ainda é exibida normalmente.
      }
    }, 2500);

    return () => window.clearTimeout(timer);
  }, [profileId, role]);

  function shufflePose() {
    setPoseIndex((current) => NEO_POSES.indexOf(randomItem(NEO_POSES, NEO_POSES[current])));
  }

  function toggleChat() {
    if (!open) shufflePose();
    setOpen((current) => !current);
    setShowNudge(false);
  }

  function openChat() {
    if (!open) shufflePose();
    setOpen(true);
    setShowNudge(false);
  }

  async function send(suggestedText?: string) {
    const text = (suggestedText ?? input).trim();
    if (!text || loading) return;

    const next = [...messages, { role: "user" as const, content: text }];
    setMessages(next);
    if (suggestedText === undefined) setInput("");
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.map(({ role, content }) => ({ role, content })) }),
      });
      const json = await res.json();
      if (json.promptSent) setLastPrompt(json.promptSent);
      if (!res.ok) throw new Error(json.error ?? "Falha ao falar com a Neo.");
      setMessages([...next, { role: "assistant", content: json.reply, mood: moodForReply(json.reply) }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao falar com a Neo.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {showNudge && !open && (
        <button type="button" className="neo-chat-nudge" onClick={openChat}>
          Separei uma recomendação rápida para você ✨
        </button>
      )}

      <button
        type="button"
        onClick={toggleChat}
        aria-label={open ? "Fechar conversa com a Neo" : "Conversar com a Neo"}
        aria-expanded={open}
        className={`neo-chat-launcher${open ? " is-open" : ""}`}
      >
        <Image
          key={launcherMood}
          src={NEO_MOODS[launcherMood].src}
          alt=""
          title={NEO_MOODS[launcherMood].label}
          width={72}
          height={72}
          sizes="64px"
          className="neo-chat-launcher-image"
        />
        {open && <span className="neo-chat-close" aria-hidden="true">×</span>}
        {showNudge && !open && <span className="neo-chat-unread" aria-hidden="true" />}
      </button>

      {open && (
        <section className="neo-chat-panel" role="dialog" aria-label="Conversa com a Neo">
          <header className="neo-chat-header">
            <div className="neo-chat-identity">
              <Image
                key={poseIndex}
                src={NEO_POSES[poseIndex].src}
                alt={NEO_POSES[poseIndex].label}
                width={64}
                height={64}
                sizes="56px"
                className="neo-chat-header-pose"
              />
              <div>
                <strong>Neo</strong>
                <span>Sua companheira de estudos</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowPrompt((current) => !current)}
              title="Ver prompt enviado ao modelo"
              aria-label="Ver prompt enviado ao modelo"
              className="neo-chat-prompt-toggle"
            >
              {showPrompt ? "Ocultar prompt" : "Ver prompt"}
            </button>
          </header>

          {showPrompt && (
            <div className="neo-chat-prompt">
              {lastPrompt ? (
                lastPrompt.map((message, index) => (
                  <div key={index}>
                    <strong>[{message.role}]</strong> {message.content}
                  </div>
                ))
              ) : (
                <div className="neo-chat-muted">Carregando prompt…</div>
              )}
            </div>
          )}

          <div
            ref={listRef}
            className="neo-chat-messages"
            role="log"
            aria-live="polite"
            aria-relevant="additions"
          >
            {messages.map((message, index) => (
              <div key={index} className={`neo-chat-message-row is-${message.role}`}>
                {message.role === "assistant" && (
                  <Image
                    src={NEO_MOODS[message.mood ?? "animado"].src}
                    alt=""
                    title={NEO_MOODS[message.mood ?? "animado"].label}
                    width={32}
                    height={32}
                    sizes="28px"
                    className="neo-chat-message-avatar"
                  />
                )}
                <div className="neo-chat-message">
                  {message.role === "assistant" ? <ChatMarkdown text={message.content} /> : message.content}
                </div>
              </div>
            ))}
            {loading && (
              <div className="neo-chat-message-row is-assistant">
                <Image
                  src={NEO_MOODS.pensativo.src}
                  alt=""
                  width={32}
                  height={32}
                  sizes="28px"
                  className="neo-chat-message-avatar is-thinking"
                />
                <div className="neo-chat-typing">Neo está digitando…</div>
              </div>
            )}
            {error && <div className="neo-chat-error">{error}</div>}
          </div>

          {role === "aluno" && (
            <div className="neo-chat-quick-actions">
              <button
                type="button"
                onClick={() => void send("Neo, me dê uma recomendação rápida e prática de estudo para hoje.")}
                disabled={loading}
              >
                ✨ Quero uma recomendação
              </button>
            </div>
          )}

          <form
            className="neo-chat-composer"
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            <input
              className="form-control"
              placeholder="Escreva sua mensagem…"
              aria-label="Mensagem para a Neo"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              disabled={loading}
            />
            <button
              type="submit"
              className={`neo-chat-send${loading ? " is-loading" : ""}`}
              disabled={loading || !input.trim()}
              aria-label={loading ? "Enviando mensagem" : "Enviar mensagem"}
              title="Enviar"
            >
              {loading ? (
                <span className="neo-chat-send-spinner" aria-hidden="true" />
              ) : (
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
                  <path
                    d="M4.4 19.6 21 12 4.4 4.4a.6.6 0 0 0-.83.7L5.6 11.3a.9.9 0 0 0 .8.6l7.1.1-7.1.1a.9.9 0 0 0-.8.6l-2.03 6.2a.6.6 0 0 0 .83.7Z"
                    fill="currentColor"
                  />
                </svg>
              )}
            </button>
          </form>
        </section>
      )}
    </>
  );
}
