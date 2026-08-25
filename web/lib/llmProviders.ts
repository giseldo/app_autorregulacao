// Metadados dos provedores de LLM suportados pelo chatbot — sem segredos,
// então esse módulo pode ser importado tanto no server (lib/llm.ts) quanto
// direto em componentes client (o formulário de Configurações).
//
// Todos falam o protocolo OpenAI de chat/completions; "compativel" é o
// coringa para endpoints próprios, onde a Base URL vem da configuração
// (coluna base_url, migration 0016) em vez deste catálogo.
export type LlmProvider = "groq" | "deepseek" | "openrouter" | "xai" | "compativel";

export interface LlmModelOption {
  value: string;
  label: string;
}

export interface LlmProviderInfo {
  label: string;
  baseUrl: string;
  defaultModel: string;
  models: LlmModelOption[];
  keyHelpUrl: string;
}

export const LLM_PROVIDERS: Record<LlmProvider, LlmProviderInfo> = {
  groq: {
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1/chat/completions",
    defaultModel: "llama-3.3-70b-versatile",
    models: [
      { value: "llama-3.3-70b-versatile", label: "Llama 3.3 70B Versatile" },
      { value: "llama-3.1-8b-instant", label: "Llama 3.1 8B Instant" },
      { value: "deepseek-r1-distill-llama-70b", label: "DeepSeek R1 Distill Llama 70B (via Groq)" },
      { value: "gemma2-9b-it", label: "Gemma 2 9B IT" },
    ],
    keyHelpUrl: "https://console.groq.com/keys",
  },
  deepseek: {
    label: "DeepSeek",
    baseUrl: "https://api.deepseek.com/chat/completions",
    defaultModel: "deepseek-chat",
    models: [
      { value: "deepseek-chat", label: "DeepSeek Chat (V3)" },
      { value: "deepseek-reasoner", label: "DeepSeek Reasoner (R1)" },
    ],
    keyHelpUrl: "https://platform.deepseek.com/api_keys",
  },
  openrouter: {
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1/chat/completions",
    defaultModel: "openai/gpt-4o-mini",
    models: [
      { value: "openai/gpt-4o-mini", label: "GPT-4o mini (via OpenRouter)" },
      { value: "anthropic/claude-sonnet-4", label: "Claude Sonnet 4 (via OpenRouter)" },
      { value: "google/gemini-2.0-flash-001", label: "Gemini 2.0 Flash (via OpenRouter)" },
      { value: "meta-llama/llama-3.3-70b-instruct", label: "Llama 3.3 70B (via OpenRouter)" },
    ],
    // O catálogo do OpenRouter é enorme e muda toda semana — a lista acima é
    // só atalho; o campo de modelo aceita qualquer slug.
    keyHelpUrl: "https://openrouter.ai/settings/keys",
  },
  xai: {
    label: "xAI (Grok)",
    baseUrl: "https://api.x.ai/v1/chat/completions",
    defaultModel: "grok-4-fast",
    models: [
      { value: "grok-4-fast", label: "Grok 4 Fast" },
      { value: "grok-4", label: "Grok 4" },
      { value: "grok-3-mini", label: "Grok 3 Mini" },
    ],
    keyHelpUrl: "https://console.x.ai",
  },
  compativel: {
    label: "OpenAI compatível (endpoint próprio)",
    baseUrl: "",
    defaultModel: "gpt-4o-mini",
    models: [],
    keyHelpUrl: "https://platform.openai.com/docs/api-reference/chat",
  },
};

export const DEFAULT_LLM_PROVIDER: LlmProvider = "groq";

export function isLlmProvider(value: string): value is LlmProvider {
  return value === "groq" || value === "deepseek" || value === "openrouter" || value === "xai" || value === "compativel";
}
