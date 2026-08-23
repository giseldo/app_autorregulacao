import { describe, expect, it } from "vitest";
import {
  cronbachAlpha,
  holmAdjust,
  median,
  pearson,
  normalTwoTailedP,
  pairedTTest,
  tTwoTailedP,
  welchTTest,
  wilcoxonSignedRank,
} from "./stats";

describe("cronbachAlpha", () => {
  it("retorna null com menos de 2 respondentes", () => {
    expect(cronbachAlpha([[1, 2, 3]])).toBeNull();
  });

  it("retorna null com menos de 2 itens", () => {
    expect(cronbachAlpha([[1], [2], [3]])).toBeNull();
  });

  it("retorna null quando a variância total é zero (todas as respostas iguais)", () => {
    const matrix = [
      [4, 4, 4, 4],
      [4, 4, 4, 4],
      [4, 4, 4, 4],
    ];
    expect(cronbachAlpha(matrix)).toBeNull();
  });

  it("retorna 1 quando os itens são perfeitamente consistentes entre si", () => {
    const matrix = [
      [1, 1, 1, 1],
      [3, 3, 3, 3],
      [5, 5, 5, 5],
      [7, 7, 7, 7],
    ];
    expect(cronbachAlpha(matrix)).toBeCloseTo(1, 6);
  });

  it("calcula um alfa intermediário para respostas parcialmente consistentes", () => {
    const matrix = [
      [7, 6, 7, 5],
      [1, 2, 1, 3],
      [5, 5, 4, 6],
      [2, 3, 2, 1],
      [6, 7, 6, 7],
    ];
    const alpha = cronbachAlpha(matrix);
    expect(alpha).not.toBeNull();
    expect(alpha!).toBeGreaterThan(0.5);
    expect(alpha!).toBeLessThan(1);
  });
});

describe("median", () => {
  it("retorna null para lista vazia", () => {
    expect(median([])).toBeNull();
  });

  it("retorna o valor do meio para lista de tamanho ímpar", () => {
    expect(median([3, 1, 2])).toBe(2);
  });

  it("retorna a média dos dois valores centrais para lista de tamanho par", () => {
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });
});

describe("tTwoTailedP", () => {
  // Valores de referência: p obtido por integração numérica da densidade t
  // (independente da beta incompleta usada na implementação) e conferido com
  // os valores críticos clássicos de tabela.
  it("reproduz os valores críticos de tabela", () => {
    expect(tTwoTailedP(2.228, 10)).toBeCloseTo(0.05, 3);
    expect(tTwoTailedP(2.086, 20)).toBeCloseTo(0.05, 3);
    expect(tTwoTailedP(3.169, 10)).toBeCloseTo(0.01, 3);
    expect(tTwoTailedP(3.1623, 4)).toBeCloseTo(0.0341, 3);
    expect(tTwoTailedP(1.0, 5)).toBeCloseTo(0.3632, 3);
  });

  it("t = 0 não é significativo e p cresce/decresce na direção certa", () => {
    expect(tTwoTailedP(0, 10)).toBeCloseTo(1, 6);
    expect(tTwoTailedP(4, 10)).toBeLessThan(tTwoTailedP(2, 10));
  });
});

describe("normalTwoTailedP", () => {
  it("z = 1.96 corresponde a p ≈ 0.05", () => {
    expect(normalTwoTailedP(1.96)).toBeCloseTo(0.05, 4);
    expect(normalTwoTailedP(0)).toBeCloseTo(1, 6);
    expect(normalTwoTailedP(-2.58)).toBeCloseTo(0.0099, 4);
  });
});

describe("pairedTTest", () => {
  it("retorna null com menos de 2 pares", () => {
    expect(pairedTTest([3], [5])).toBeNull();
  });

  it("retorna null quando todas as diferenças são iguais (sem variância)", () => {
    expect(pairedTTest([3, 4, 5], [4, 5, 6])).toBeNull();
    expect(pairedTTest([3, 4, 5], [3, 4, 5])).toBeNull();
  });

  it("calcula t, df, d e p de um exemplo conferido à mão", () => {
    const r = pairedTTest([3, 4, 5, 2, 6], [4, 5, 5, 4, 7]);
    expect(r).not.toBeNull();
    expect(r!.n).toBe(5);
    expect(r!.meanDiff).toBeCloseTo(1, 6);
    expect(r!.sdDiff).toBeCloseTo(Math.SQRT1_2, 6);
    expect(r!.t).toBeCloseTo(3.1623, 3);
    expect(r!.df).toBe(4);
    expect(r!.d).toBeCloseTo(1.4142, 3);
    expect(r!.p).toBeCloseTo(0.0341, 3);
  });

  it("diferença negativa (piora) dá t negativo com o mesmo p", () => {
    const sobe = pairedTTest([3, 4, 5, 2, 6], [4, 5, 5, 4, 7])!;
    const desce = pairedTTest([4, 5, 5, 4, 7], [3, 4, 5, 2, 6])!;
    expect(desce.t).toBeCloseTo(-sobe.t, 6);
    expect(desce.p).toBeCloseTo(sobe.p, 6);
    expect(desce.meanDiff).toBeCloseTo(-1, 6);
  });
});

describe("wilcoxonSignedRank", () => {
  it("descarta empates e retorna null se sobrar menos de 2 diferenças", () => {
    expect(wilcoxonSignedRank([3, 4, 5], [3, 4, 5])).toBeNull();
    expect(wilcoxonSignedRank([3, 4, 5], [3, 4, 6])).toBeNull();
  });

  it("todas as diferenças no mesmo sentido dão W = 0 e p pequeno", () => {
    // Diferenças distintas (0.5 … 4), logo sem empate e sem correção:
    // W+ = 36, média = 18, variância = 8·9·17/24 = 51.
    const pre = [1, 1, 1, 1, 1, 1, 1, 1];
    const pos = [1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
    const r = wilcoxonSignedRank(pre, pos)!;
    expect(r.n).toBe(8);
    expect(r.w).toBe(0); // nenhum posto negativo
    expect(r.z).toBeCloseTo(2.4505, 3); // (36 − 18 − 0.5) / √51
    expect(r.p).toBeLessThan(0.05);
  });

  it("aplica a correção de empates na variância", () => {
    // Mesma direção, mas todas as diferenças iguais a +1: um único grupo de 8
    // empates tira (8³ − 8)/48 = 10.5 da variância (51 → 40.5), o que aumenta z.
    const pre = [1, 2, 3, 4, 5, 6, 7, 1];
    const r = wilcoxonSignedRank(pre, pre.map((v) => v + 1))!;
    expect(r.z).toBeCloseTo(17.5 / Math.sqrt(40.5), 6);
    expect(r.z).toBeGreaterThan(2.4505); // maior que o mesmo caso sem empates
  });

  it("mudanças simétricas não são significativas", () => {
    const r = wilcoxonSignedRank([1, 2, 3, 4], [2, 1, 4, 3])!;
    expect(r.z).toBe(0);
    expect(r.p).toBeCloseTo(1, 6);
  });

  it("ignora do n os pares que não mudaram", () => {
    const r = wilcoxonSignedRank([1, 2, 3, 4, 5], [2, 2, 4, 4, 6])!;
    expect(r.n).toBe(3);
  });
});

describe("holmAdjust", () => {
  it("devolve lista vazia para entrada vazia", () => {
    expect(holmAdjust([])).toEqual([]);
  });

  it("multiplica pelo número de testes restantes, na ordem original", () => {
    // ordenados: 0.01 (×3 = 0.03), 0.03 (×2 = 0.06), 0.04 (×1 = 0.04 → 0.06 pela escada)
    expect(holmAdjust([0.01, 0.04, 0.03])).toEqual([0.03, 0.06, 0.06]);
  });

  it("nunca passa de 1 e é monotônico", () => {
    const adj = holmAdjust([0.4, 0.5, 0.9]);
    expect(Math.max(...adj)).toBeLessThanOrEqual(1);
    expect(adj[0]).toBeLessThanOrEqual(adj[1]);
    expect(adj[1]).toBeLessThanOrEqual(adj[2]);
  });

  it("com um único teste não altera o p", () => {
    expect(holmAdjust([0.023])).toEqual([0.023]);
  });
});

describe("welchTTest", () => {
  it("retorna null quando algum grupo tem menos de 2 observações", () => {
    expect(welchTTest([5], [1, 2, 3])).toBeNull();
  });

  it("retorna null quando não há variância nenhuma nos dois grupos", () => {
    expect(welchTTest([4, 4, 4], [6, 6, 6])).toBeNull();
  });

  it("calcula t, gl de Welch, p e d de um exemplo conferido à mão", () => {
    // médias 3 e 5, variâncias 2.5 em ambos, n = 5 → t = −2, gl = 8,
    // d = −2/√2.5 = −1.2649, p bicaudal ≈ 0.0805.
    const r = welchTTest([1, 2, 3, 4, 5], [3, 4, 5, 6, 7])!;
    expect(r.t).toBeCloseTo(-2, 6);
    expect(r.df).toBeCloseTo(8, 6);
    expect(r.d).toBeCloseTo(-1.2649, 3);
    expect(r.p).toBeCloseTo(0.0805, 3);
    expect(r.meanDiff).toBeCloseTo(-2, 6);
  });

  it("é simétrico ao trocar os grupos de lado", () => {
    const ab = welchTTest([1, 2, 3, 4, 5], [3, 4, 5, 6, 7])!;
    const ba = welchTTest([3, 4, 5, 6, 7], [1, 2, 3, 4, 5])!;
    expect(ba.t).toBeCloseTo(-ab.t, 6);
    expect(ba.p).toBeCloseTo(ab.p, 6);
  });
});

describe("pearson", () => {
  it("retorna null com menos de 3 pares ou série constante", () => {
    expect(pearson([1, 2], [3, 4])).toBeNull();
    expect(pearson([5, 5, 5, 5], [1, 2, 3, 4])).toBeNull();
  });

  it("r = 1 para relação linear crescente perfeita e −1 para decrescente", () => {
    expect(pearson([1, 2, 3, 4], [2, 4, 6, 8])!.r).toBeCloseTo(1, 6);
    expect(pearson([1, 2, 3, 4], [8, 6, 4, 2])!.r).toBeCloseTo(-1, 6);
  });

  it("calcula r e p de um exemplo conferido à mão", () => {
    // x = [1,2,3,4,5], y = [2,4,5,4,5]: Sxy = 6, Sxx = 10, Syy = 6,
    // r = 6/√60 = 0.7746 → t = 2.1213 com gl = 3.
    const r = pearson([1, 2, 3, 4, 5], [2, 4, 5, 4, 5])!;
    expect(r.n).toBe(5);
    expect(r.r).toBeCloseTo(0.7746, 4);
    expect(r.p).toBeCloseTo(tTwoTailedP(2.1213, 3), 4); // t arredondado no comentário
    expect(r.p).toBeGreaterThan(0.05); // n pequeno: não significativo
  });

  it("não quebra com correlação perfeita (denominador do t zeraria)", () => {
    const r = pearson([1, 2, 3, 4], [2, 4, 6, 8])!;
    expect(Number.isFinite(r.p)).toBe(true);
    expect(r.p).toBeLessThan(0.001);
  });
});
