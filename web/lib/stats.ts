// Funções estatísticas puras (sem dependência de Supabase/Next) — extraídas
// de app/actions/evaluation.ts para poderem ser testadas isoladamente.

/** Alfa de Cronbach padrão (k itens, variância amostral) a partir da matriz
 * linhas=respondentes, colunas=itens. null se não houver dado suficiente
 * (n < 2 ou k < 2) ou variância total zero (nenhuma diferença entre respostas). */
export function cronbachAlpha(matrix: number[][]): number | null {
  const n = matrix.length;
  const k = matrix[0]?.length ?? 0;
  if (n < 2 || k < 2) return null;

  const itemVariances = Array.from({ length: k }, (_, j) => {
    const col = matrix.map((row) => row[j]);
    const mean = col.reduce((a, b) => a + b, 0) / n;
    return col.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1);
  });
  const totals = matrix.map((row) => row.reduce((a, b) => a + b, 0));
  const totalMean = totals.reduce((a, b) => a + b, 0) / n;
  const totalVariance = totals.reduce((a, b) => a + (b - totalMean) ** 2, 0) / (n - 1);
  if (totalVariance === 0) return null;

  const sumItemVar = itemVariances.reduce((a, b) => a + b, 0);
  return (k / (k - 1)) * (1 - sumItemVar / totalVariance);
}

/** Mediana de uma lista de números; null para lista vazia. */
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// ─────────────────────────────────────────────
// Comparação pré × pós (amostras pareadas)
//
// Tudo aqui é implementado à mão de propósito: uma biblioteca de estatística
// entraria no bundle da função serverless por causa de duas telas, e as
// distribuições necessárias (t de Student e normal) cabem em poucas linhas.
// ─────────────────────────────────────────────

/** log(Γ(x)) — aproximação de Lanczos (g=7), erro relativo < 1e-15. */
function lnGamma(x: number): number {
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lnGamma(1 - x);
  const z = x - 1;
  let a = c[0];
  const t = z + 7.5;
  for (let i = 1; i < 9; i++) a += c[i] / (z + i);
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a);
}

/** Fração continuada da beta incompleta (Lentz modificado, Numerical Recipes). */
function betacf(a: number, b: number, x: number): number {
  const TINY = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < TINY) d = TINY;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 200; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 3e-14) break;
  }
  return h;
}

/** Beta incompleta regularizada I_x(a, b). */
function incompleteBeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const front = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2)
    ? (front * betacf(a, b, x)) / a
    : 1 - (front * betacf(b, a, 1 - x)) / b;
}

/** p bicaudal da distribuição t de Student. */
export function tTwoTailedP(t: number, df: number): number {
  if (df <= 0) return 1;
  if (!Number.isFinite(t)) return 0;
  return incompleteBeta(df / 2, 0.5, df / (df + t * t));
}

/** erfc(x) — aproximação de Chebyshev (Numerical Recipes), erro < 1.2e-7. */
function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + z / 2);
  const ans =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t *
                  (0.09678418 +
                    t *
                      (-0.18628806 +
                        t *
                          (0.27886807 +
                            t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))
    );
  return x >= 0 ? ans : 2 - ans;
}

/** p bicaudal da normal padrão. */
export function normalTwoTailedP(z: number): number {
  return erfc(Math.abs(z) / Math.SQRT2);
}

export interface PairedTTestResult {
  /** Número de pares (alunos com pré E pós). */
  n: number;
  meanPre: number;
  meanPos: number;
  /** pós − pré: positivo = melhorou. */
  meanDiff: number;
  sdDiff: number;
  t: number;
  df: number;
  /** p bicaudal. */
  p: number;
  /** Tamanho de efeito de Cohen para medidas repetidas (dz = média/DP das diferenças). */
  d: number;
}

/** Teste t para amostras pareadas. `pre[i]` e `pos[i]` são o mesmo respondente.
 * null quando não dá para calcular: menos de 2 pares ou diferença sem variância
 * (todo mundo mudou exatamente a mesma coisa — inclusive o caso de ninguém ter mudado). */
export function pairedTTest(pre: number[], pos: number[]): PairedTTestResult | null {
  const n = Math.min(pre.length, pos.length);
  if (n < 2) return null;

  const diffs = Array.from({ length: n }, (_, i) => pos[i] - pre[i]);
  const meanDiff = diffs.reduce((a, b) => a + b, 0) / n;
  const varDiff = diffs.reduce((a, b) => a + (b - meanDiff) ** 2, 0) / (n - 1);
  const sdDiff = Math.sqrt(varDiff);
  if (sdDiff === 0) return null;

  const t = meanDiff / (sdDiff / Math.sqrt(n));
  const df = n - 1;
  return {
    n,
    meanPre: pre.slice(0, n).reduce((a, b) => a + b, 0) / n,
    meanPos: pos.slice(0, n).reduce((a, b) => a + b, 0) / n,
    meanDiff,
    sdDiff,
    t,
    df,
    p: tTwoTailedP(t, df),
    d: meanDiff / sdDiff,
  };
}

export interface WilcoxonResult {
  /** Pares com diferença diferente de zero (empates são descartados). */
  n: number;
  /** Menor entre a soma dos postos positivos e a dos negativos. */
  w: number;
  z: number;
  /** p bicaudal pela aproximação normal — com n < 10 é só indicativo. */
  p: number;
}

/** Wilcoxon dos postos sinalizados (pareado, não-paramétrico) pela aproximação
 * normal com correção de continuidade e correção para empates. Alternativa ao t
 * quando a amostra é pequena ou a diferença não é simétrica — o caso comum em
 * escala Likert. null se sobrarem menos de 2 diferenças não nulas. */
export function wilcoxonSignedRank(pre: number[], pos: number[]): WilcoxonResult | null {
  const len = Math.min(pre.length, pos.length);
  const diffs = Array.from({ length: len }, (_, i) => pos[i] - pre[i]).filter((d) => d !== 0);
  const n = diffs.length;
  if (n < 2) return null;

  // Postos de |diferença|, com posto médio nos empates.
  const sorted = diffs
    .map((d) => ({ abs: Math.abs(d), sign: Math.sign(d) }))
    .sort((a, b) => a.abs - b.abs);
  const ranks = new Array<number>(n);
  const tieGroups: number[] = [];
  let i = 0;
  while (i < n) {
    let j = i;
    while (j + 1 < n && sorted[j + 1].abs === sorted[i].abs) j++;
    const avg = (i + j + 2) / 2; // postos são 1-based
    for (let k = i; k <= j; k++) ranks[k] = avg;
    if (j > i) tieGroups.push(j - i + 1);
    i = j + 1;
  }

  let wPlus = 0;
  let wMinus = 0;
  for (let k = 0; k < n; k++) {
    if (sorted[k].sign > 0) wPlus += ranks[k];
    else wMinus += ranks[k];
  }

  const mean = (n * (n + 1)) / 4;
  const tieCorrection = tieGroups.reduce((acc, t) => acc + (t ** 3 - t), 0) / 48;
  const variance = (n * (n + 1) * (2 * n + 1)) / 24 - tieCorrection;
  if (variance <= 0) return null;

  const w = Math.min(wPlus, wMinus);
  // max(0, …): a correção de continuidade não pode empurrar z para negativo
  // quando W+ está praticamente em cima da média (nenhuma diferença sistemática).
  const z = Math.max(0, Math.abs(wPlus - mean) - 0.5) / Math.sqrt(variance);
  return { n, w, z, p: normalTwoTailedP(z) };
}

/** Correção de Holm-Bonferroni para múltiplas comparações (aqui: um teste por
 * construto na mesma amostra). Devolve os p ajustados na ORDEM ORIGINAL —
 * compare cada um com o mesmo α de sempre (0.05). Mais poderosa que Bonferroni
 * simples e igualmente válida para controlar o erro tipo I do conjunto. */
export function holmAdjust(ps: number[]): number[] {
  const m = ps.length;
  if (m === 0) return [];

  const ordered = ps.map((p, i) => ({ p, i })).sort((a, b) => a.p - b.p);
  const adjusted = new Array<number>(m);
  let running = 0;
  ordered.forEach(({ p, i }, k) => {
    // Escada não decrescente: um p ajustado nunca pode ficar menor que o anterior.
    running = Math.max(running, Math.min(1, (m - k) * p));
    adjusted[i] = running;
  });
  return adjusted;
}

export interface WelchTTestResult {
  n1: number;
  n2: number;
  mean1: number;
  mean2: number;
  /** média do grupo 1 menos a do grupo 2. */
  meanDiff: number;
  t: number;
  /** Graus de liberdade de Welch-Satterthwaite (fracionários). */
  df: number;
  p: number;
  /** d de Cohen com desvio-padrão combinado. */
  d: number;
}

/** Teste t de Welch (duas amostras independentes, sem supor variâncias iguais)
 * — aqui: comparar a avaliação das recomendações automáticas com a das recomendações
 * escritas pelo professor, que são grupos diferentes e de tamanhos diferentes.
 * null quando algum grupo tem menos de 2 observações ou as duas variâncias são
 * zero (nada a testar). */
export function welchTTest(a: number[], b: number[]): WelchTTestResult | null {
  const n1 = a.length;
  const n2 = b.length;
  if (n1 < 2 || n2 < 2) return null;

  const mean1 = a.reduce((x, y) => x + y, 0) / n1;
  const mean2 = b.reduce((x, y) => x + y, 0) / n2;
  const v1 = a.reduce((acc, v) => acc + (v - mean1) ** 2, 0) / (n1 - 1);
  const v2 = b.reduce((acc, v) => acc + (v - mean2) ** 2, 0) / (n2 - 1);

  const se2 = v1 / n1 + v2 / n2;
  if (se2 === 0) return null;

  const t = (mean1 - mean2) / Math.sqrt(se2);
  // Welch-Satterthwaite: graus de liberdade fracionários, é isso que dispensa
  // a suposição de variâncias iguais.
  const df = se2 ** 2 / ((v1 / n1) ** 2 / (n1 - 1) + (v2 / n2) ** 2 / (n2 - 1));

  const pooledSd = Math.sqrt(((n1 - 1) * v1 + (n2 - 1) * v2) / (n1 + n2 - 2));
  return {
    n1,
    n2,
    mean1,
    mean2,
    meanDiff: mean1 - mean2,
    t,
    df,
    p: tTwoTailedP(t, df),
    d: pooledSd === 0 ? 0 : (mean1 - mean2) / pooledSd,
  };
}

export interface CorrelationResult {
  /** Pares usados (observações com os dois valores presentes). */
  n: number;
  /** Coeficiente de Pearson, entre −1 e 1. */
  r: number;
  /** p bicaudal de H0: r = 0 (t = r√(n−2)/√(1−r²), gl = n−2). */
  p: number;
}

/** Correlação de Pearson entre duas séries pareadas. null se houver menos de 3
 * pares ou se alguma série for constante (correlação indefinida). */
export function pearson(x: number[], y: number[]): CorrelationResult | null {
  const n = Math.min(x.length, y.length);
  if (n < 3) return null;

  const mx = x.slice(0, n).reduce((a, b) => a + b, 0) / n;
  const my = y.slice(0, n).reduce((a, b) => a + b, 0) / n;

  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx;
    const dy = y[i] - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  if (sxx === 0 || syy === 0) return null;

  const r = sxy / Math.sqrt(sxx * syy);
  // |r| = 1 zera o denominador do t; nesse caso a associação é perfeita.
  const rClamped = Math.min(0.999999999999, Math.max(-0.999999999999, r));
  const t = (rClamped * Math.sqrt(n - 2)) / Math.sqrt(1 - rClamped * rClamped);
  return { n, r, p: tTwoTailedP(t, n - 2) };
}
