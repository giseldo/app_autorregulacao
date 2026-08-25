import { LLM_PROVIDERS, type LlmModelOption, type LlmProvider } from "./llmProviders";

/** Resolve o catálogo do provedor. Para endpoints próprios, deriva /models da
 * URL completa de chat/completions informada na configuração. */
export function modelsUrlFor(provider: LlmProvider, customBaseUrl: string): string | null {
  if (provider !== "compativel") return LLM_PROVIDERS[provider].modelsUrl;

  try {
    const url = new URL(customBaseUrl.trim());
    if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) return null;

    const trimmedPath = url.pathname.replace(/\/+$/, "");
    if (/\/chat\/completions$/i.test(trimmedPath)) {
      url.pathname = trimmedPath.replace(/\/chat\/completions$/i, "/models");
    } else if (/\/responses$/i.test(trimmedPath)) {
      url.pathname = trimmedPath.replace(/\/responses$/i, "/models");
    } else if (/\/v\d+$/i.test(trimmedPath)) {
      url.pathname = `${trimmedPath}/models`;
    } else {
      return null;
    }
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

type ModelRecord = { id?: unknown; name?: unknown };

/** Normaliza os formatos OpenAI (`data`) e xAI (`models`) sem repassar ao
 * navegador metadados desnecessários de preço, permissões ou proprietário. */
export function parseModelsPayload(payload: unknown): LlmModelOption[] {
  if (!payload || typeof payload !== "object") return [];
  const root = payload as { data?: unknown; models?: unknown };
  const raw = Array.isArray(root.data) ? root.data : Array.isArray(root.models) ? root.models : [];
  const unique = new Map<string, LlmModelOption>();

  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const { id, name } = item as ModelRecord;
    if (typeof id !== "string") continue;
    const value = id.trim();
    if (!value || value.length > 200) continue;
    const readableName = typeof name === "string" && name.trim() ? name.trim() : value;
    unique.set(value, { value, label: readableName.slice(0, 240) });
    if (unique.size >= 500) break;
  }

  return [...unique.values()].sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
}

export function mergeModelOptions(...groups: LlmModelOption[][]): LlmModelOption[] {
  const unique = new Map<string, LlmModelOption>();
  for (const group of groups) {
    for (const option of group) unique.set(option.value, option);
  }
  return [...unique.values()];
}
