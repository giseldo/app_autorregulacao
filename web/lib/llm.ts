import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { LLM_PROVIDERS, DEFAULT_LLM_PROVIDER, isLlmProvider, type LlmProvider } from "@/lib/llmProviders";

export class LlmNotConfiguredError extends Error {
  constructor() {
    super("Chatbot indisponível: nenhuma chave de API configurada em Configurações.");
  }
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface InternalSettings {
  provider: LlmProvider;
  model: string;
  apiKey: string | null;
}

/** De onde veio a configuração em vigor para uma conta:
 * - "pessoal": linha própria em user_llm_settings (com chave utilizável);
 * - "global": linha única de llm_settings (o padrão do app);
 * - "bootstrap": nada salvo ainda — caindo na env GROQ_API_KEY (ou nada). */
export type LlmConfigSource = "pessoal" | "global" | "bootstrap";

async function buildSettings(
  provider: string | null,
  model: string,
  storedKey: string | null
): Promise<InternalSettings> {
  const p: LlmProvider = provider && isLlmProvider(provider) ? provider : DEFAULT_LLM_PROVIDER;
  return {
    provider: p,
    model: model || LLM_PROVIDERS[p].defaultModel,
    // Fallback pro env var antigo (GROQ_API_KEY) enquanto não há chave salva —
    // mantém quem já tinha configurado via .env funcionando sem quebrar.
    apiKey: storedKey || (p === "groq" ? process.env.GROQ_API_KEY ?? null : null),
  };
}

/** Padrão global do app: tabela llm_settings (linha única, editada pelo
 * professor em Configurações). */
async function getGlobalSettings(): Promise<InternalSettings> {
  const admin = createAdminClient();
  const { data } = await admin.from("llm_settings").select("*").eq("id", true).maybeSingle();
  return buildSettings(data?.provider ?? null, data?.model || "", data?.api_key ?? null);
}

/** Override pessoal da conta (user_llm_settings); null se não houver linha. */
async function getPersonalSettings(profileId: string): Promise<InternalSettings | null> {
  const admin = createAdminClient();
  const { data } = await admin.from("user_llm_settings").select("*").eq("profile_id", profileId).maybeSingle();
  if (!data) return null;
  return buildSettings(data.provider, data.model, data.api_key);
}

/** Resolve a configuração EM VIGOR para uma conta. A pessoal vence quando tem
 * chave utilizável; senão vale a global; se nenhuma tiver chave, devolve a
 * global mesmo assim (source "bootstrap") e é o chatWithLlm que reclama. */
export async function resolveLlmSettings(profileId?: string): Promise<{
  settings: InternalSettings;
  source: LlmConfigSource;
}> {
  const global = await getGlobalSettings();

  if (profileId) {
    const pessoal = await getPersonalSettings(profileId);
    if (pessoal?.apiKey) return { settings: pessoal, source: "pessoal" };
  }
  if (global.apiKey) return { settings: global, source: "global" };
  return { settings: global, source: "bootstrap" };
}

/** Campos seguros pra exibir na tela de Configurações (padrão global) — nunca
 * inclui a api_key. */
export async function getLlmSettingsPublic(): Promise<{
  provider: LlmProvider;
  model: string;
  hasApiKey: boolean;
}> {
  const s = await getGlobalSettings();
  return { provider: s.provider, model: s.model, hasApiKey: !!s.apiKey };
}

/** Campos seguros da configuração PESSOAL de uma conta, mais o aviso de qual
 * fonte está valendo agora (para o card "Meu chatbot"). */
export async function getMyLlmSettingsPublic(profileId: string): Promise<{
  temPessoal: boolean;
  provider: LlmProvider;
  model: string;
  hasApiKey: boolean;
  source: LlmConfigSource;
}> {
  const [adminResult, ativa] = await Promise.all([
    (async () => {
      const admin = createAdminClient();
      const { data } = await admin
        .from("user_llm_settings")
        .select("provider, model, api_key")
        .eq("profile_id", profileId)
        .maybeSingle();
      return data;
    })(),
    resolveLlmSettings(profileId),
  ]);

  const fallbackProvider =
    adminResult && isLlmProvider(adminResult.provider) ? adminResult.provider : DEFAULT_LLM_PROVIDER;
  return {
    temPessoal: adminResult != null,
    provider: adminResult ? fallbackProvider : ativa.settings.provider,
    model: adminResult?.model || "",
    hasApiKey: !!adminResult?.api_key,
    source: ativa.source,
  };
}

export async function chatWithLlm(
  messages: ChatMessage[],
  profileId?: string
): Promise<string> {
  const { settings } = await resolveLlmSettings(profileId);
  const { provider, model, apiKey } = settings;
  if (!apiKey) throw new LlmNotConfiguredError();

  const info = LLM_PROVIDERS[provider];
  const res = await fetch(info.baseUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model, messages, temperature: 0.5, max_tokens: 600 }),
  });

  if (!res.ok) {
    throw new Error(`Erro na API da ${info.label} (${res.status}): ${await res.text()}`);
  }

  const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return json.choices?.[0]?.message?.content?.trim() ?? "Não consegui gerar uma resposta agora.";
}
