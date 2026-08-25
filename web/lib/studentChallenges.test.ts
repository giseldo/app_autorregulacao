import { describe, expect, it } from "vitest";
import { challengeForConstruct, priorityConstruct } from "./studentChallenges";

describe("desafios personalizados", () => {
  it("seleciona o construto mais abaixo do limite", () => {
    expect(priorityConstruct({ Motivação: 3.8, Metacognição: 2.9 }, 4)).toBe("Metacognição");
  });

  it("mapeia nomes acentuados para o catalogo", () => {
    expect(challengeForConstruct("Metacognição").titulo).toBe("Explicar sem consultar");
  });
});
