// Big Five Personality Inventory — 5 fatores, escala 1-5, 20 itens.
// Itens com reversa=true são pontuados como 6 - valor antes de calcular a média.

export type BigFiveQuestion = {
  id_questao: string;
  fator: string;
  constructo: string;
  dsc_questao: string;
  ordem: number;
  reversa: boolean;
};

export type ConstructDef = {
  constructo: string;
  label: string;
  icon: string;
  help: string;
  /** true = pontuação alta é desfavorável (Neuroticismo). */
  invertido?: boolean;
};

export const ALL_CONSTRUCTS: ConstructDef[] = [
  {
    constructo: "Neuroticismo",
    label: "Neuroticismo",
    icon: "😟",
    help: "Tendência a experimentar emoções negativas como ansiedade, estresse e instabilidade emocional.",
    invertido: true,
  },
  {
    constructo: "Extroversão",
    label: "Extroversão",
    icon: "🗣️",
    help: "Orientação para o mundo externo: sociabilidade, energia, entusiasmo e assertividade.",
  },
  {
    constructo: "Abertura à Experiência",
    label: "Abertura",
    icon: "🔭",
    help: "Curiosidade intelectual, imaginação, criatividade e abertura a novas experiências.",
  },
  {
    constructo: "Agradabilidade",
    label: "Agradabilidade",
    icon: "🤝",
    help: "Cooperação, confiança, gentileza e orientação para o bem-estar dos outros.",
  },
  {
    constructo: "Conscienciosidade",
    label: "Conscienciosidade",
    icon: "📋",
    help: "Organização, disciplina, responsabilidade e persistência para atingir objetivos.",
  },
];

/** Calcula a média por fator, aplicando a inversão (6 - valor) nos itens marcados. */
export function scoreConstructs(
  questions: BigFiveQuestion[],
  answers: Record<string, number>
): Record<string, number> {
  const sums: Record<string, { total: number; count: number }> = {};

  for (const q of questions) {
    const raw = answers[q.id_questao];
    if (raw == null) continue;
    const valor = q.reversa ? 6 - raw : raw;
    if (!sums[q.constructo]) sums[q.constructo] = { total: 0, count: 0 };
    sums[q.constructo].total += valor;
    sums[q.constructo].count += 1;
  }

  return Object.fromEntries(
    Object.entries(sums).map(([c, { total, count }]) => [c, count > 0 ? total / count : 0])
  );
}

/** Retorna "high" se a pontuação está acima do limite (ou abaixo, para invertido). */
export function statusFor(
  score: number,
  limite = 3,
  invertido = false
): "high" | "low" {
  const above = score >= limite;
  return invertido ? (above ? "low" : "high") : (above ? "high" : "low");
}
