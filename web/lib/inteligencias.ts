// Inteligências Múltiplas (Howard Gardner) — 8 inteligências, escala 1-5, 32 itens.
// Todos os itens são positivamente keyed (nenhum reverso).

export type ImQuestion = {
  id_questao: string;
  inteligencia: string;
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
};

export const ALL_CONSTRUCTS: ConstructDef[] = [
  {
    constructo: "Linguística",
    label: "Linguística",
    icon: "📖",
    help: "Habilidade com linguagem, leitura, escrita e comunicação verbal.",
  },
  {
    constructo: "Lógico-Matemática",
    label: "Lógico-Matemática",
    icon: "🔢",
    help: "Raciocínio lógico, matemática, padrões numéricos e pensamento científico.",
  },
  {
    constructo: "Espacial",
    label: "Espacial",
    icon: "🗺️",
    help: "Percepção visual-espacial, orientação, desenho e pensamento em imagens.",
  },
  {
    constructo: "Musical",
    label: "Musical",
    icon: "🎵",
    help: "Sensibilidade a ritmos, melodias, sons e padrões musicais.",
  },
  {
    constructo: "Corporal-Cinestésica",
    label: "Corporal-Cinestésica",
    icon: "🤸",
    help: "Coordenação motora, aprendizado pelo fazer, expressão corporal e habilidades físicas.",
  },
  {
    constructo: "Interpessoal",
    label: "Interpessoal",
    icon: "👥",
    help: "Empatia, compreensão dos outros, trabalho em equipe e liderança.",
  },
  {
    constructo: "Intrapessoal",
    label: "Intrapessoal",
    icon: "🪞",
    help: "Autoconhecimento, reflexão, consciência das próprias emoções e objetivos.",
  },
  {
    constructo: "Naturalista",
    label: "Naturalista",
    icon: "🌿",
    help: "Afinidade com a natureza, percepção do ambiente natural e interesse em ciências naturais.",
  },
];

/** Calcula a média por inteligência (nenhum item tem reversa, mas o campo existe). */
export function scoreConstructs(
  questions: ImQuestion[],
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
