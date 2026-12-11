// Definições e cálculo de score dos 6 construtos do instrumento de
// autorregulação usado no experimento (34 itens — ver migration
// 0008_construct_model_autorregulacao.sql). Nenhum item deste instrumento é
// de pontuação invertida.

import { cronbachAlpha } from "./stats";

export interface ConstructDef {
  constructo: string;
  label: string;
  icon: string;
  help: string;
  /** true = pontuação ALTA é ruim. Nenhum construto deste instrumento é invertido. */
  invertido?: boolean;
}

export const ALL_CONSTRUCTS: ConstructDef[] = [
  {
    constructo: "Motivação",
    label: "Motivação",
    icon: "🎯",
    help: "Confiança e disposição do aluno para concluir as atividades da disciplina e definir metas de estudo.",
  },
  {
    constructo: "Metacognição",
    label: "Metacognição",
    icon: "🧠",
    help: "Frequência com que o aluno planeja, monitora a própria compreensão e ajusta a forma de estudar.",
  },
  {
    constructo: "Estratégias de Aprendizado",
    label: "Estratégias de Aprendizado",
    icon: "📚",
    help: "Uso de resumos, mapas mentais, diferentes recursos e revisão regular do material estudado.",
  },
  {
    constructo: "Autocontrole Emocional",
    label: "Autocontrole Emocional",
    icon: "😌",
    help: "Capacidade de gerenciar estresse, manter a calma e lidar com frustração diante de dificuldades.",
  },
  {
    constructo: "Ambiente de Estudo",
    label: "Ambiente de Estudo",
    icon: "🏡",
    help: "Organização do ambiente, cronograma e materiais de estudo, e busca de ajuda quando necessário.",
  },
  {
    constructo: "Autonomia e Autodisciplina",
    label: "Autonomia e Autodisciplina",
    icon: "💪",
    help: "Responsabilidade do aluno pelo próprio progresso: decidir, avaliar e ajustar seu processo de aprendizagem.",
  },
];

export function constructDef(constructo: string): ConstructDef | undefined {
  return ALL_CONSTRUCTS.find((c) => c.constructo === constructo);
}

/**
 * Calcula a média por construto a partir das respostas de UMA aplicação.
 * Itens marcados `reversa` são invertidos (8 - valor) antes de entrar na média,
 * seguindo a pontuação padrão do MSLQ (escala 1-7). Ver nota em
 * supabase/migrations/0003_seed_mslq_questions.sql sobre a diferença em
 * relação ao app Streamlit original, que não invertia esses itens.
 */
export function scoreConstructs(
  questions: { id_questao: string; constructo: string; reversa: boolean }[],
  answers: Record<string, number>
): Record<string, number> {
  const acc: Record<string, { total: number; count: number }> = {};
  for (const q of questions) {
    const raw = answers[q.id_questao];
    if (raw == null) continue;
    const valor = q.reversa ? 8 - raw : raw;
    const bucket = (acc[q.constructo] ??= { total: 0, count: 0 });
    bucket.total += valor;
    bucket.count += 1;
  }
  const result: Record<string, number> = {};
  for (const [constructo, { total, count }] of Object.entries(acc)) {
    result[constructo] = count ? total / count : 0;
  }
  return result;
}

/** O construto mais abaixo do limite numa aplicação — null se nenhum estiver
 * abaixo (nada a recomendar). Usado pela recomendação automática e pela lista
 * de atenção do dashboard, para os dois apontarem para o mesmo construto. */
export function weakestConstruct(scores: Record<string, number>, limite: number): ConstructDef | null {
  const below = ALL_CONSTRUCTS.map((c) => ({ c, v: scores[c.constructo] }))
    .filter((x): x is { c: ConstructDef; v: number } => x.v != null)
    .filter((x) => (x.c.invertido ? x.v >= limite : x.v < limite))
    .sort((a, b) => (a.c.invertido ? b.v - a.v : a.v - b.v));
  return below.length > 0 ? below[0].c : null;
}

/** Réplica o critério do Streamlit: score >= limite é "alto"; para o construto
 * invertido (Ansiedade), o sentido bom/ruim é trocado. */
export function statusFor(score: number, limite: number, invertido = false): "high" | "low" {
  const acimaDoLimite = score >= limite;
  if (invertido) return acimaDoLimite ? "low" : "high";
  return acimaDoLimite ? "high" : "low";
}

export interface ConstructReliability {
  constructo: string;
  label: string;
  icon: string;
  /** Itens do construto no banco de questões. */
  itens: number;
  /** Aplicações que responderam TODOS os itens do construto (as demais não
   * entram: o alfa exige a matriz completa). */
  n: number;
  alpha: number | null;
}

/**
 * Consistência interna (alfa de Cronbach) do instrumento NESTA amostra, por
 * construto e no conjunto dos itens — a evidência de confiabilidade que se
 * reporta ao descrever o questionário usado.
 *
 * Recebe uma entrada por aplicação (mapa id_questao → valor bruto) e aplica a
 * mesma inversão de itens reversos usada em scoreConstructs, para o alfa falar
 * dos mesmos números que os escores mostrados nas telas.
 */
export function instrumentReliability(
  questions: { id_questao: string; constructo: string; reversa: boolean }[],
  responses: Record<string, number>[]
): { byConstruct: ConstructReliability[]; overall: { itens: number; n: number; alpha: number | null } } {
  const valueOf = (q: { id_questao: string; reversa: boolean }, r: Record<string, number>) => {
    const raw = r[q.id_questao];
    return raw == null ? null : q.reversa ? 8 - raw : raw;
  };

  /** Só as aplicações que responderam todos os itens da lista viram linhas. */
  const matrixFor = (items: { id_questao: string; reversa: boolean }[]) =>
    responses
      .map((r) => items.map((q) => valueOf(q, r)))
      .filter((row): row is number[] => row.every((v) => v != null));

  const byConstruct = ALL_CONSTRUCTS.map((c) => {
    const items = questions.filter((q) => q.constructo === c.constructo);
    const matrix = matrixFor(items);
    return {
      constructo: c.constructo,
      label: c.label,
      icon: c.icon,
      itens: items.length,
      n: matrix.length,
      alpha: items.length >= 2 ? cronbachAlpha(matrix) : null,
    };
  });

  const allItems = questions.filter((q) => ALL_CONSTRUCTS.some((c) => c.constructo === q.constructo));
  const overallMatrix = matrixFor(allItems);
  return {
    byConstruct,
    overall: {
      itens: allItems.length,
      n: overallMatrix.length,
      alpha: allItems.length >= 2 ? cronbachAlpha(overallMatrix) : null,
    },
  };
}
