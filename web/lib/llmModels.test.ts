import { describe, expect, it } from "vitest";
import { mergeModelOptions, modelsUrlFor, parseModelsPayload } from "./llmModels";

describe("modelsUrlFor", () => {
  it("usa o endpoint oficial do provedor conhecido", () => {
    expect(modelsUrlFor("groq", "")).toBe("https://api.groq.com/openai/v1/models");
  });

  it("deriva /models de um endpoint OpenAI compatível", () => {
    expect(modelsUrlFor("compativel", "https://llm.exemplo.edu/v1/chat/completions?x=1")).toBe(
      "https://llm.exemplo.edu/v1/models"
    );
    expect(modelsUrlFor("compativel", "http://localhost:11434/v1")).toBe(
      "http://localhost:11434/v1/models"
    );
  });

  it("rejeita URL incompatível ou com credenciais embutidas", () => {
    expect(modelsUrlFor("compativel", "https://usuario:senha@host/v1/chat/completions")).toBeNull();
    expect(modelsUrlFor("compativel", "file:///tmp/modelos")).toBeNull();
    expect(modelsUrlFor("compativel", "https://host/endpoint-arbitrario")).toBeNull();
  });
});

describe("parseModelsPayload", () => {
  it("normaliza data no formato OpenAI e remove duplicatas", () => {
    expect(
      parseModelsPayload({ data: [{ id: "modelo-b" }, { id: "modelo-a", name: "Modelo A" }, { id: "modelo-b" }] })
    ).toEqual([
      { value: "modelo-a", label: "Modelo A" },
      { value: "modelo-b", label: "modelo-b" },
    ]);
  });

  it("normaliza models no formato xAI e ignora entradas inválidas", () => {
    expect(parseModelsPayload({ models: [{ id: "grok-4", name: "Grok 4" }, { name: "sem id" }, null] })).toEqual([
      { value: "grok-4", label: "Grok 4" },
    ]);
  });
});

describe("mergeModelOptions", () => {
  it("prioriza o rótulo do último grupo para o mesmo id", () => {
    expect(
      mergeModelOptions(
        [{ value: "m1", label: "Estático" }],
        [{ value: "m1", label: "Carregado" }, { value: "m2", label: "Modelo 2" }]
      )
    ).toEqual([
      { value: "m1", label: "Carregado" },
      { value: "m2", label: "Modelo 2" },
    ]);
  });
});
