"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { modelsUrlFor, parseModelsPayload } from "@/lib/llmModels";
import { canReuseStoredKey, isLlmProvider, type LlmModelOption } from "@/lib/llmProviders";

const KEY_REQUIRED_ON_CHANGE =
  "Você trocou o provedor ou o endpoint: informe a chave de API de novo. Por segurança, a chave salva só vale para o provedor e o endereço em que foi cadastrada.";

export type LlmActionState = { error?: string; success?: string } | undefined;
export type LlmModelsResult = { models: LlmModelOption[] } | { error: string };

type LoadModelsInput = {
  provider: string;
  apiKey: string;
  baseUrl: string;
  variante: "global" | "pessoal";
};

/** Consulta o catálogo do provedor sem nunca devolver a chave ao Client
 * Component. A chave digitada é usada só nesta requisição; quando o campo está
 * vazio, a action recupera a chave já salva (Vault na variante pessoal). */
export async function loadAvailableLlmModels(input: LoadModelsInput): Promise<LlmModelsResult> {
  const provider = typeof input.provider === "string" ? input.provider : "";
  const variante = input.variante === "global" ? "global" : "pessoal";
  const apiKeyInput = typeof input.apiKey === "string" ? input.apiKey.trim() : "";
  const baseUrlInput = typeof input.baseUrl === "string" ? input.baseUrl.trim() : "";

  if (!isLlmProvider(provider)) return { error: "Escolha um provedor válido." };
  if (apiKeyInput.length > 10_000 || baseUrlInput.length > 2_000) {
    return { error: "A chave ou a URL informada excede o tamanho permitido." };
  }

  const { profile } = await requireProfile(variante === "global" ? "professor" : undefined);
  const admin = createAdminClient();
  let apiKey = apiKeyInput;
  let storedBaseUrl: string | null = null;

  if (!apiKey) {
    if (variante === "global") {
      const { data } = await admin
        .from("llm_settings")
        .select("provider, api_key, base_url")
        .eq("id", true)
        .maybeSingle();
      storedBaseUrl = data?.base_url ?? null;
      if (canReuseStoredKey(
        { provider: data?.provider, baseUrl: storedBaseUrl },
        { provider, baseUrl: baseUrlInput || storedBaseUrl }
      )) {
        apiKey = data?.api_key ?? "";
      }
      if (!apiKey && provider === "groq") apiKey = process.env.GROQ_API_KEY?.trim() ?? "";
    } else {
      const { data } = await admin
        .from("user_llm_settings")
        .select("provider, api_key_secret_id, base_url")
        .eq("profile_id", profile.id)
        .maybeSingle();
      storedBaseUrl = data?.base_url ?? null;
      if (
        data?.api_key_secret_id &&
        canReuseStoredKey(
          { provider: data.provider, baseUrl: storedBaseUrl },
          { provider, baseUrl: baseUrlInput || storedBaseUrl }
        )
      ) {
        const { data: storedKey } = await admin.rpc("get_user_llm_api_key", {
          p_profile_id: profile.id,
        });
        apiKey = storedKey?.trim() ?? "";
      }
    }
  }

  if (!apiKey && provider !== "compativel") {
    return {
      error:
        "Informe a chave deste provedor ou salve-a primeiro. Uma chave de outro provedor não é reutilizada.",
    };
  }

  const modelsUrl = modelsUrlFor(provider, baseUrlInput || storedBaseUrl || "");
  if (!modelsUrl) {
    return {
      error:
        "Não foi possível determinar o catálogo. Informe uma Base URL terminada em /v1 ou /chat/completions.",
    };
  }

  try {
    const response = await fetch(modelsUrl, {
      method: "GET",
      headers: {
        Accept: "application/json",
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        return { error: "A chave foi recusada pelo provedor ou não tem permissão para listar modelos." };
      }
      if (response.status === 429) return { error: "O provedor limitou as consultas. Tente novamente em instantes." };
      if (response.status === 404) return { error: "Este endpoint não oferece uma rota de catálogo de modelos." };
      return { error: `O provedor não conseguiu listar os modelos (HTTP ${response.status}).` };
    }

    const contentLength = Number(response.headers.get("content-length") || 0);
    if (contentLength > 2_000_000) return { error: "O catálogo retornado pelo provedor é grande demais." };

    const models = parseModelsPayload(await response.json());
    if (models.length === 0) return { error: "O provedor respondeu, mas não retornou modelos compatíveis." };
    return { models };
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      return { error: "O provedor demorou demais para responder. Tente novamente." };
    }
    return { error: "Não foi possível consultar os modelos deste provedor." };
  }
}

export async function saveLlmSettings(_prev: LlmActionState, formData: FormData): Promise<LlmActionState> {
  const { profile } = await requireProfile("professor");

  const provider = (formData.get("provider") as string) || "";
  const model = ((formData.get("model") as string) || "").trim();
  const apiKeyInput = ((formData.get("api_key") as string) || "").trim();
  const baseUrlInput = ((formData.get("base_url") as string) || "").trim();

  if (!isLlmProvider(provider)) return { error: "Escolha um provedor válido." };
  if (!model) return { error: "Informe um modelo." };

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("llm_settings")
    .select("provider, api_key, base_url")
    .eq("id", true)
    .maybeSingle();

  // Base URL só existe no provedor "compativel"; nos demais vale a do catálogo.
  const baseUrl = provider === "compativel" ? baseUrlInput || existing?.base_url || null : null;
  if (provider === "compativel" && !baseUrl) {
    return {
      error: "Informe a Base URL do endpoint compatível (ex.: http://localhost:11434/v1/chat/completions).",
    };
  }

  // Campo de chave em branco = manter a chave já salva, mas só se ela continuar
  // indo para o mesmo provedor e endereço (ver canReuseStoredKey).
  const reuse = canReuseStoredKey({ provider: existing?.provider, baseUrl: existing?.base_url }, { provider, baseUrl });
  if (!apiKeyInput && existing?.api_key && !reuse) return { error: KEY_REQUIRED_ON_CHANGE };
  const apiKey = apiKeyInput || (reuse ? existing?.api_key : null) || null;

  const { error } = await admin.from("llm_settings").upsert(
    {
      id: true,
      provider,
      model,
      api_key: apiKey,
      base_url: baseUrl,
      updated_at: new Date().toISOString(),
      updated_by: profile.id,
    },
    { onConflict: "id" }
  );

  if (error) return { error: error.message };
  revalidatePath("/professor/configuracoes");
  return { success: "Configuração do chatbot salva." };
}

/** Salva a configuração PESSOAL do perfil logado (override em user_llm_settings).
 * Vale para aluno e professor. A chave fica criptografada no Supabase Vault;
 * a tabela pessoal guarda só a referência e nunca é acessada pelo navegador. */
export async function saveMyLlmSettings(_prev: LlmActionState, formData: FormData): Promise<LlmActionState> {
  const { profile } = await requireProfile();

  const provider = (formData.get("provider") as string) || "";
  const model = ((formData.get("model") as string) || "").trim();
  const apiKeyInput = ((formData.get("api_key") as string) || "").trim();
  const baseUrlInput = ((formData.get("base_url") as string) || "").trim();

  if (!isLlmProvider(provider)) return { error: "Escolha um provedor válido." };
  if (!model) return { error: "Informe um modelo." };

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("user_llm_settings")
    .select("provider, base_url, api_key_secret_id")
    .eq("profile_id", profile.id)
    .maybeSingle();

  // Base URL só existe no provedor "compativel"; nos demais vale a do catálogo.
  const baseUrl = provider === "compativel" ? baseUrlInput || existing?.base_url || null : null;
  if (provider === "compativel" && !baseUrl) {
    return {
      error: "Informe a Base URL do endpoint compatível (ex.: http://localhost:11434/v1/chat/completions).",
    };
  }

  // Chave em branco mantém o segredo do Vault só se ele continuar indo para o
  // mesmo provedor e endereço.
  if (
    !apiKeyInput &&
    existing?.api_key_secret_id &&
    !canReuseStoredKey({ provider: existing.provider, baseUrl: existing.base_url }, { provider, baseUrl })
  ) {
    return { error: KEY_REQUIRED_ON_CHANGE };
  }

  const { error } = await admin.from("user_llm_settings").upsert(
    {
      profile_id: profile.id,
      provider,
      model,
      base_url: baseUrl,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "profile_id" }
  );

  if (error) {
    if (/user_llm_settings/.test(error.message)) {
      return {
        error:
          "A tabela de configuração pessoal não existe neste banco ainda — rode a migration " +
          "supabase/migrations/0015_user_llm_settings.sql no projeto Supabase.",
      };
    }
    return { error: error.message };
  }

  // Só cria/atualiza o segredo quando o usuário informou uma chave nova. O RPC
  // é restrito à service_role e associa o segredo à linha recém-salva.
  if (apiKeyInput) {
    const { error: keyError } = await admin.rpc("set_user_llm_api_key", {
      p_profile_id: profile.id,
      p_api_key: apiKeyInput,
    });
    if (keyError) {
      return {
        error:
          "A configuração foi salva, mas não foi possível proteger a chave no Vault: " + keyError.message,
      };
    }
  }

  revalidatePath("/professor/configuracoes");
  revalidatePath("/aluno/perfil");
  return {
    success: apiKeyInput
      ? "Configuração pessoal salva — sua chave ficou protegida e não precisará ser informada novamente."
      : "Configuração pessoal salva — a chave protegida anteriormente foi mantida.",
  };
}

/** Remove o override pessoal; a conta volta a usar o padrão global do app. */
export async function clearMyLlmSettings(): Promise<LlmActionState> {
  const { profile } = await requireProfile();
  const admin = createAdminClient();

  // O trigger da migration do Vault também apaga o segredo associado.
  const { error } = await admin.from("user_llm_settings").delete().eq("profile_id", profile.id);
  if (error) return { error: error.message };

  revalidatePath("/professor/configuracoes");
  revalidatePath("/aluno/perfil");
  return { success: "Configuração pessoal removida — você usa agora o padrão do app." };
}
