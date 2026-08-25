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
  modelsUrl: string;
  defaultModel: string;
  models: LlmModelOption[];
  keyHelpUrl: string;
}

export const LLM_PROVIDERS: Record<LlmProvider, LlmProviderInfo> = {
  groq: {
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1/chat/completions",
    modelsUrl: "https://api.groq.com/openai/v1/models",
    defaultModel: "openai/gpt-oss-20b",
    models: [
      { value: "openai/gpt-oss-20b", label: "GPT OSS 20B" },
      { value: "openai/gpt-oss-120b", label: "GPT OSS 120B" },
      { value: "groq/compound-mini", label: "Groq Compound Mini" },
    ],
    keyHelpUrl: "https://console.groq.com/keys",
  },
  deepseek: {
    label: "DeepSeek",
    baseUrl: "https://api.deepseek.com/chat/completions",
    modelsUrl: "https://api.deepseek.com/models",
    defaultModel: "deepseek-v4-flash",
    models: [
      { value: "deepseek-v4-flash", label: "DeepSeek V4 Flash" },
      { value: "deepseek-v4-pro", label: "DeepSeek V4 Pro" },
    ],
    keyHelpUrl: "https://platform.deepseek.com/api_keys",
  },
  openrouter: {
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1/chat/completions",
    modelsUrl: "https://openrouter.ai/api/v1/models",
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
    modelsUrl: "https://api.x.ai/v1/language-models",
    defaultModel: "grok-4.3",
    models: [
      { value: "grok-4.3", label: "Grok 4.3" },
      { value: "grok-build-0.1", label: "Grok Build 0.1" },
    ],
    keyHelpUrl: "https://console.x.ai",
  },
  compativel: {
    label: "OpenAI compatível (endpoint próprio)",
    baseUrl: "",
    modelsUrl: "",
    defaultModel: "gpt-4o-mini",
    models: [],
    keyHelpUrl: "https://platform.openai.com/docs/api-reference/chat",
  },
};

export const DEFAULT_LLM_PROVIDER: LlmProvider = "groq";

export function isLlmProvider(value: string): value is LlmProvider {
  return value === "groq" || value === "deepseek" || value === "openrouter" || value === "xai" || value === "compativel";
}
