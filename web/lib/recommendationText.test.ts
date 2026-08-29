import { describe, expect, it } from "vitest";
import { formatRecommendationText } from "./recommendationText";

describe("texto de recomendação", () => {
  it("transforma a barra separadora em quebra de linha", () => {
    expect(formatRecommendationText("Primeiro passo. / Segundo passo. / Terceiro passo.")).toBe(
      "Primeiro passo.\nSegundo passo.\nTerceiro passo."
    );
  });

  it("preserva barras de datas, notas e endereços", () => {
    const text = "Prazo 20/08, nota 6/7 e https://exemplo.com/material.";
    expect(formatRecommendationText(text)).toBe(text);
  });
});
