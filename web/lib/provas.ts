// Provas de Matemática e Língua Portuguesa — Ensino Médio
// Pontuação simples (0-10) + estimativa de proficiência SAEB para simulação escolar.
//
// A nota SAEB real usa TRI (Teoria de Resposta ao Item) com parâmetros calibrados
// por item. Aqui usamos interpolação linear na escala oficial do SAEB para o 3º ano
// do Ensino Médio, método equivalente ao utilizado em simuladores escolares:
//   proficiência = min + (acertos / total) × (max - min)
//
// Referência dos intervalos: INEP – Escalas de Proficiência do SAEB (Ensino Médio).

export type Disciplina = "matematica" | "portugues";

export type ProvaQuestao = {
  id: number;
  disciplina: string;
  enunciado: string;
  alt_a: string;
  alt_b: string;
  alt_c: string;
  alt_d: string;
  correta: string;
  ordem: number;
};

export type ProvaAplicacao = {
  id: string;
  student_id: string;
  course_id: string | null;
  disciplina: string;
  label: string | null;
  applied_at: string;
};

export type ProvaResposta = {
  application_id: string;
  questao_id: number;
  resposta: string;
};

export type NivelSaeb = "Insuficiente" | "Básico" | "Adequado" | "Avançado";

// Escala SAEB 3º ano Ensino Médio
const SAEB = {
  matematica: { min: 225, max: 425 },
  portugues:  { min: 200, max: 425 },
} as const;

// Limiares de nível por disciplina (INEP)
const NIVEIS: Record<Disciplina, [number, number, number]> = {
  matematica: [275, 325, 375],
  portugues:  [300, 350, 400],
};

/** Nota simples de 0 a 10 com 2 casas decimais. */
export function notaSimples(acertos: number, total: number): number {
  if (total === 0) return 0;
  return Math.round((acertos / total) * 10 * 100) / 100;
}

/** Proficiência estimada na escala SAEB (interpolação linear). */
export function proficienciaSaeb(acertos: number, total: number, disciplina: Disciplina): number {
  if (total === 0) return SAEB[disciplina].min;
  const { min, max } = SAEB[disciplina];
  return Math.round(min + (acertos / total) * (max - min));
}

/** Nível de desempenho segundo os padrões do SAEB para o EM. */
export function nivelSaeb(proficiencia: number, disciplina: Disciplina): NivelSaeb {
  const [basico, adequado, avancado] = NIVEIS[disciplina];
  if (proficiencia < basico)   return "Insuficiente";
  if (proficiencia < adequado) return "Básico";
  if (proficiencia < avancado) return "Adequado";
  return "Avançado";
}

/** Cor CSS para o nível (classes do design system). */
export function corNivel(nivel: NivelSaeb): string {
  return nivel === "Avançado"   ? "score-high"
       : nivel === "Adequado"   ? "score-high"
       : nivel === "Básico"     ? "score-low"
       : "score-low";
}

/** Conta acertos a partir do mapa questaoId → resposta do aluno. */
export function contarAcertos(
  questoes: ProvaQuestao[],
  respostas: Record<number, string>
): number {
  return questoes.filter((q) => respostas[q.id] === q.correta).length;
}

export const DISCIPLINA_LABEL: Record<Disciplina, string> = {
  matematica: "Matemática",
  portugues:  "Língua Portuguesa",
};

export const DISCIPLINA_ICON: Record<Disciplina, string> = {
  matematica: "📐",
  portugues:  "📖",
};
