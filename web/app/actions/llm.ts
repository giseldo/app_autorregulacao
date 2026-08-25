"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { isLlmProvider } from "@/lib/llmProviders";

export type LlmActionState = { error?: string; success?: string } | undefined;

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
    .select("api_key, base_url")
    .eq("id", true)
    .maybeSingle();

  // Campo de chave em branco = manter a chave já salva (não sobrescreve com "").
  // Base URL só é obrigatória (e usada) no provedor "compativel".
  const apiKey = apiKeyInput || existing?.api_key || null;
  const baseUrl =
    provider === "compativel" ? baseUrlInput || existing?.base_url || null : baseUrlInput || null;
  if (provider === "compativel" && !baseUrl) {
    return {
      error: "Informe a Base URL do endpoint compatível (ex.: http://localhost:11434/v1/chat/completions).",
    };
  }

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
    .select("base_url")
    .eq("profile_id", profile.id)
    .maybeSingle();

  // Chave em branco não toca no segredo já salvo no Vault. Base URL só é
  // obrigatória no provedor "compativel".
  const baseUrl =
    provider === "compativel" ? baseUrlInput || existing?.base_url || null : baseUrlInput || null;
  if (provider === "compativel" && !baseUrl) {
    return {
      error: "Informe a Base URL do endpoint compatível (ex.: http://localhost:11434/v1/chat/completions).",
    };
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
