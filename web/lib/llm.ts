import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { LLM_PROVIDERS, DEFAULT_LLM_PROVIDER, effectiveBaseUrl, isLlmProvider, type LlmProvider } from "@/lib/llmProviders";

export class LlmNotConfiguredError extends Error {
  constructor(message = "Chatbot indisponível: nenhuma chave de API configurada em Configurações.") {
    super(message);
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
  /** Endpoint completo (chat/completions). Só preenchido para o provedor
   * "compativel" — nos demais vale a URL fixa do catálogo. */
  baseUrl: string | null;
}

/** De onde veio a configuração em vigor para uma conta:
 * - "pessoal": linha própria em user_llm_settings (com chave utilizável);
 * - "global": linha única de llm_settings (o padrão do app);
 * - "bootstrap": nada salvo ainda — caindo na env GROQ_API_KEY (ou nada). */
export type LlmConfigSource = "pessoal" | "global" | "bootstrap";

async function buildSettings(
  provider: string | null,
  model: string,
  storedKey: string | null,
  storedBaseUrl: string | null
): Promise<InternalSettings> {
  const p: LlmProvider = provider && isLlmProvider(provider) ? provider : DEFAULT_LLM_PROVIDER;
  return {
    provider: p,
    model: model || LLM_PROVIDERS[p].defaultModel,
    // Fallback pro env var antigo (GROQ_API_KEY) enquanto não há chave salva —
    // mantém quem já tinha configurado via .env funcionando sem quebrar.
    apiKey: storedKey || (p === "groq" ? process.env.GROQ_API_KEY ?? null : null),
    // Só o "compativel" usa URL própria; os demais vão sempre para a URL do
    // catálogo, mesmo que haja uma base_url antiga salva no banco.
    baseUrl: effectiveBaseUrl(p, storedBaseUrl) || null,
  };
}

/** Padrão global do app: tabela llm_settings (linha única, editada pelo
 * professor em Configurações). */
async function getGlobalSettings(): Promise<InternalSettings> {
  const admin = createAdminClient();
  const { data } = await admin.from("llm_settings").select("*").eq("id", true).maybeSingle();
  return buildSettings(data?.provider ?? null, data?.model || "", data?.api_key ?? null, data?.base_url ?? null);
}

/** Override pessoal da conta (user_llm_settings); null se não houver linha. */
async function getPersonalSettings(profileId: string): Promise<InternalSettings | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("user_llm_settings")
    .select("provider, model, base_url, api_key_secret_id")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (!data) return null;

  const { data: storedKey } = data.api_key_secret_id
    ? await admin.rpc("get_user_llm_api_key", { p_profile_id: profileId })
    : { data: null };
  return buildSettings(data.provider, data.model, storedKey, data.base_url);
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
  baseUrl: string;
}> {
  const s = await getGlobalSettings();
  return { provider: s.provider, model: s.model, hasApiKey: !!s.apiKey, baseUrl: s.baseUrl ?? "" };
}

/** Campos seguros da configuração PESSOAL de uma conta, mais o aviso de qual
 * fonte está valendo agora (para o card "Meu chatbot"). */
export async function getMyLlmSettingsPublic(profileId: string): Promise<{
  temPessoal: boolean;
  provider: LlmProvider;
  model: string;
  hasApiKey: boolean;
  baseUrl: string;
  source: LlmConfigSource;
}> {
  const [adminResult, ativa] = await Promise.all([
    (async () => {
      const admin = createAdminClient();
      const { data } = await admin
        .from("user_llm_settings")
        .select("provider, model, api_key_secret_id, base_url")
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
    hasApiKey: !!adminResult?.api_key_secret_id,
    baseUrl: adminResult?.base_url ?? "",
    source: ativa.source,
  };
}

export async function chatWithLlm(
  messages: ChatMessage[],
  profileId?: string
): Promise<string> {
  const { settings } = await resolveLlmSettings(profileId);
  const { provider, model, apiKey, baseUrl } = settings;
  if (!apiKey) throw new LlmNotConfiguredError();

  const info = LLM_PROVIDERS[provider];
  if (!baseUrl) {
    throw new LlmNotConfiguredError(
      "Endpoint não configurado: informe a Base URL do provedor compatível em Configurações."
    );
  }

  const res = await fetch(baseUrl, {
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
