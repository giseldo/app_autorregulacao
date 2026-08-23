import { describe, expect, it } from "vitest";
import {
  ALL_CONSTRUCTS,
  constructDef,
  instrumentReliability,
  scoreConstructs,
  statusFor,
} from "./mslq";

const QUESTIONS = [
  { id_questao: "q1", constructo: "Motivação", reversa: false },
  { id_questao: "q2", constructo: "Motivação", reversa: false },
  { id_questao: "q3", constructo: "Metacognição", reversa: false },
  { id_questao: "q4", constructo: "Metacognição", reversa: true },
];

describe("scoreConstructs", () => {
  it("calcula a média simples por construto", () => {
    const scores = scoreConstructs(QUESTIONS, { q1: 6, q2: 4 });
    expect(scores["Motivação"]).toBe(5);
  });

  it("inverte itens marcados como reversa (8 - valor)", () => {
    const scores = scoreConstructs(QUESTIONS, { q3: 5, q4: 5 });
    // q3 raw=5, q4 invertido = 8-5=3 → média (5+3)/2 = 4
    expect(scores["Metacognição"]).toBe(4);
  });

  it("ignora perguntas sem resposta", () => {
    const scores = scoreConstructs(QUESTIONS, { q1: 7 });
    expect(scores["Motivação"]).toBe(7);
    expect(scores["Metacognição"]).toBeUndefined();
  });

  it("retorna objeto vazio quando não há respostas", () => {
    expect(scoreConstructs(QUESTIONS, {})).toEqual({});
  });
});

describe("statusFor", () => {
  it("classifica como 'high' quando score >= limite (não invertido)", () => {
    expect(statusFor(5, 5)).toBe("high");
    expect(statusFor(6, 5)).toBe("high");
  });

  it("classifica como 'low' quando score < limite (não invertido)", () => {
    expect(statusFor(4, 5)).toBe("low");
  });

  it("inverte o sentido bom/ruim quando invertido=true", () => {
    expect(statusFor(6, 5, true)).toBe("low");
    expect(statusFor(4, 5, true)).toBe("high");
  });
});

describe("ALL_CONSTRUCTS / constructDef", () => {
  it("tem exatamente 6 construtos, todos não invertidos", () => {
    expect(ALL_CONSTRUCTS).toHaveLength(6);
    expect(ALL_CONSTRUCTS.every((c) => !c.invertido)).toBe(true);
  });

  it("constructDef encontra um construto existente pelo nome", () => {
    expect(constructDef("Motivação")?.icon).toBe("🎯");
  });

  it("constructDef retorna undefined para um construto inexistente", () => {
    expect(constructDef("Não existe")).toBeUndefined();
  });
});

describe("instrumentReliability", () => {
  const questions = [
    { id_questao: "q1", constructo: "Motivação", reversa: false },
    { id_questao: "q2", constructo: "Motivação", reversa: false },
    { id_questao: "q3", constructo: "Metacognição", reversa: false },
    { id_questao: "q4", constructo: "Metacognição", reversa: false },
  ];

  it("calcula alfa por construto e no conjunto dos itens", () => {
    const responses = [
      { q1: 7, q2: 7, q3: 2, q4: 2 },
      { q1: 5, q2: 5, q3: 4, q4: 4 },
      { q1: 2, q2: 2, q3: 6, q4: 6 },
      { q1: 1, q2: 1, q3: 7, q4: 7 },
    ];
    const r = instrumentReliability(questions, responses);

    const motivacao = r.byConstruct.find((c) => c.constructo === "Motivação")!;
    expect(motivacao.itens).toBe(2);
    expect(motivacao.n).toBe(4);
    expect(motivacao.alpha).toBeCloseTo(1, 6); // itens idênticos entre si
    expect(r.overall.itens).toBe(4);
    expect(r.overall.n).toBe(4);
  });

  it("ignora aplicações com item faltando (a matriz do alfa precisa ser completa)", () => {
    const responses: Record<string, number>[] = [
      { q1: 7, q2: 6, q3: 2, q4: 3 },
      { q1: 5, q2: 4, q3: 4, q4: 5 },
      { q1: 2, q3: 6, q4: 6 }, // sem q2
    ];
    const r = instrumentReliability(questions, responses);
    expect(r.byConstruct.find((c) => c.constructo === "Motivação")!.n).toBe(2);
    expect(r.byConstruct.find((c) => c.constructo === "Metacognição")!.n).toBe(3);
    expect(r.overall.n).toBe(2);
  });

  it("inverte itens reversos antes de calcular", () => {
    const comReversa = [
      { id_questao: "q1", constructo: "Motivação", reversa: false },
      { id_questao: "q2", constructo: "Motivação", reversa: true },
    ];
    // q2 é o espelho de q1 (8 - valor): depois da inversão os dois itens ficam
    // idênticos, então o alfa tem que ser 1 — sem inverter seria negativo.
    const responses = [
      { q1: 7, q2: 1 },
      { q1: 5, q2: 3 },
      { q1: 2, q2: 6 },
      { q1: 1, q2: 7 },
    ];
    const r = instrumentReliability(comReversa, responses);
    expect(r.byConstruct.find((c) => c.constructo === "Motivação")!.alpha).toBeCloseTo(1, 6);
  });

  it("devolve alfa nulo para construto sem itens no banco de questões", () => {
    const r = instrumentReliability([], [{ q1: 5 }]);
    expect(r.byConstruct.every((c) => c.alpha === null && c.itens === 0)).toBe(true);
    expect(r.overall.alpha).toBeNull();
  });
});
