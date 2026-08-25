import { describe, expect, it } from "vitest";
import { buildProfileInsights } from "./profileInsights";

describe("explicacao do perfil", () => {
  it("distingue prioridade, ponto forte e tendencia", () => {
    const result = buildProfileInsights(
      { Motivação: 3.5, Metacognição: 5.1 },
      { Motivação: 3.8, Metacognição: 4.4 },
      4
    );
    expect(result.find((x) => x.constructo === "Motivação")).toMatchObject({ status: "prioridade", trend: "caiu" });
    expect(result.find((x) => x.constructo === "Metacognição")).toMatchObject({ status: "ponto_forte", trend: "subiu" });
  });
});
