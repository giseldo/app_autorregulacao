import { describe, expect, it } from "vitest";
import { canReuseStoredKey, isLlmProvider } from "./llmProviders";

describe("canReuseStoredKey", () => {
  it("reaproveita com o mesmo provedor do catálogo, ignorando Base URL", () => {
    expect(canReuseStoredKey({ provider: "groq", baseUrl: null }, { provider: "groq", baseUrl: "https://evil.example" })).toBe(true);
  });

  it("não reaproveita ao trocar de provedor", () => {
    expect(canReuseStoredKey({ provider: "groq", baseUrl: null }, { provider: "compativel", baseUrl: "https://evil.example/v1" })).toBe(false);
    expect(canReuseStoredKey({ provider: "groq", baseUrl: null }, { provider: "mistral", baseUrl: null })).toBe(false);
  });

  it("no compatível, só com a mesma Base URL", () => {
    const stored = { provider: "compativel", baseUrl: "https://llm.escola.br/v1/chat/completions" };
    expect(canReuseStoredKey(stored, { provider: "compativel", baseUrl: "https://llm.escola.br/v1/chat/completions/" })).toBe(true);
    expect(canReuseStoredKey(stored, { provider: "compativel", baseUrl: "https://evil.example/v1/chat/completions" })).toBe(false);
  });

  it("sem configuração salva, não há o que reaproveitar", () => {
    expect(canReuseStoredKey({ provider: null, baseUrl: null }, { provider: "groq", baseUrl: null })).toBe(false);
  });
});

describe("isLlmProvider", () => {
  it("não aceita chaves herdadas de Object", () => {
    expect(isLlmProvider("mistral")).toBe(true);
    expect(isLlmProvider("toString")).toBe(false);
  });
});
