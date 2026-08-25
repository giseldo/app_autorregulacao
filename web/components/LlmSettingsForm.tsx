"use client";

import { useActionState, useState, useTransition } from "react";
import { clearMyLlmSettings, saveLlmSettings, saveMyLlmSettings, type LlmActionState } from "@/app/actions/llm";
import { LLM_PROVIDERS, type LlmProvider } from "@/lib/llmProviders";

/**
 * Formulário de provedor/modelo/chave do chatbot. Serve para as duas camadas
 * de configuração: a GLOBAL do app (llm_settings, só professor) e a PESSOAL
 * da conta logada (user_llm_settings, migration 0015) — a pessoal vence.
 * Os ids dos campos recebem prefixo porque as duas formas podem coexistir na
 * mesma página (ids duplicados quebram os <label>).
 */
export function LlmSettingsForm({
  initialProvider,
  initialModel,
  hasApiKey,
  initialBaseUrl,
  variante = "global",
}: {
  initialProvider: LlmProvider;
  initialModel: string;
  hasApiKey: boolean;
  initialBaseUrl?: string;
  variante?: "global" | "pessoal";
}) {
  const [provider, setProvider] = useState<LlmProvider>(initialProvider);
  const [model, setModel] = useState(initialModel);
  const [baseUrl, setBaseUrl] = useState(initialBaseUrl ?? "");
  const [state, formAction, pending] = useActionState<LlmActionState, FormData>(
    variante === "pessoal" ? saveMyLlmSettings : saveLlmSettings,
    undefined
  );
  const [limpando, startLimpeza] = useTransition();
  const [avisoLimpeza, setAvisoLimpeza] = useState<string | null>(null);

  const idp = variante; // prefixo dos ids ("global" / "pessoal")
  const info = LLM_PROVIDERS[provider];
  const isPresetModel = info.models.some((m) => m.value === model);

  function handleProviderChange(p: LlmProvider) {
    setProvider(p);
    setModel(LLM_PROVIDERS[p].defaultModel);
  }

  return (
    <>
      <form action={formAction}>
        <div className="form-group">
          <label htmlFor={`${idp}-provider`}>Provedor</label>
          <select
            id={`${idp}-provider`}
            name="provider"
            className="form-control"
            value={provider}
            onChange={(e) => handleProviderChange(e.target.value as LlmProvider)}
          >
            {Object.entries(LLM_PROVIDERS).map(([key, p]) => (
              <option key={key} value={key}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label htmlFor={`${idp}-model-picker`}>Modelo</label>
          {provider === "compativel" ? (
            <input
              id={`${idp}-model-picker`}
              name="model"
              type="text"
              className="form-control"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="ex: gpt-4o-mini, qwen2.5:7b (nome que o endpoint espera)"
            />
          ) : (
            <>
              <select
                id={`${idp}-model-picker`}
                className="form-control mb-2"
                value={isPresetModel ? model : "__custom__"}
                onChange={(e) => {
                  if (e.target.value !== "__custom__") setModel(e.target.value);
                }}
              >
                {info.models.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
                <option value="__custom__">Outro (digitar manualmente)</option>
              </select>
              <input
                id={`${idp}-model`}
                name="model"
                type="text"
                className="form-control"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder={`ex: ${info.defaultModel}`}
              />
            </>
          )}
        </div>

        {provider === "compativel" && (
          <div className="form-group">
            <label htmlFor={`${idp}-base_url`}>
              Base URL do endpoint <span style={{ color: "var(--danger)" }}>*</span>
            </label>
            <input
              id={`${idp}-base_url`}
              name="base_url"
              type="text"
              className="form-control"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="ex: http://localhost:11434/v1/chat/completions"
              required
            />
            <p className="text-xs text-muted mt-1">
              URL completa de chat/completions do serviço OpenAI-compatível (Ollama, vLLM, LM Studio, gateway da
              instituição…).
            </p>
          </div>
        )}

        <div className="form-group">
          <label htmlFor={`${idp}-api_key`}>
            Chave de API {info.label}
            {hasApiKey && <span className="text-xs text-muted"> — já configurada, deixe em branco para manter</span>}
          </label>
          <input
            id={`${idp}-api_key`}
            name="api_key"
            type="password"
            className="form-control"
            autoComplete="off"
            placeholder={hasApiKey ? "•••••••••••• (mantida se deixado em branco)" : "cole sua chave aqui"}
          />
          <p className="text-xs text-muted mt-1">
            Crie a chave em{" "}
            <a href={info.keyHelpUrl} target="_blank" rel="noreferrer" style={{ color: "inherit", textDecoration: "underline" }}>
              {info.keyHelpUrl}
            </a>
            . Depois de salvar, a chave fica criptografada e associada à sua conta. Você não precisa informá-la
            novamente; esta tela nunca volta a mostrar o valor.
          </p>
        </div>

        {state?.error && (
          <div className="alert alert-danger mt-3">
            <span>⚠️</span>
            <div>{state.error}</div>
          </div>
        )}
        {state?.success && (
          <div className="alert alert-success mt-3">
            <span>✅</span>
            <div>{state.success}</div>
          </div>
        )}

        <button type="submit" className="btn btn-primary mt-3" disabled={pending || !model.trim()}>
          {pending ? "Salvando…" : "Salvar configuração"}
        </button>
      </form>

      {variante === "pessoal" && (
        <div className="mt-3">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={limpando}
            onClick={() =>
              startLimpeza(async () => {
                setAvisoLimpeza(null);
                const r = await clearMyLlmSettings();
                if (r?.error) setAvisoLimpeza(r.error);
              })
            }
          >
            {limpando ? "Removendo…" : "Voltar a usar o padrão do app"}
          </button>
          {avisoLimpeza && (
            <p className="text-xs mt-2" style={{ color: "#b91c1c" }} role="alert">
              {avisoLimpeza}
            </p>
          )}
        </div>
      )}
    </>
  );
}
