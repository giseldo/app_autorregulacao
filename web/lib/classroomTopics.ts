/**
 * Agrupa atividades pelos tópicos da turma no Google Sala de Aula ("Atividades
 * 1º Bimestre", "Avaliações"...), para o app mostrar a mesma organização que o
 * professor montou no Classroom. Sem dependência de servidor: usado pelas telas
 * do aluno e do professor e coberto por teste.
 */

export type ClassroomTopic = { topicId: string; name: string; updateTime?: string };

export type TopicGroup<T> = {
  /** null para as atividades sem tópico. */
  topicId: string | null;
  name: string;
  items: T[];
};

export const NO_TOPIC_NAME = "Sem tópico";

/**
 * A ordem dos grupos imita a do Classroom: atividades sem tópico primeiro e
 * depois os tópicos do mais recentemente atualizado para o mais antigo (o
 * Classroom põe no topo o tópico que o professor moveu ou criou por último).
 * A ordem dos itens dentro de cada grupo é preservada. Grupos vazios somem.
 *
 * Uma atividade cujo tópico não veio na lista (por exemplo, se a leitura de
 * tópicos falhou) cai em "Sem tópico", para nunca sumir da tela.
 */
export function groupByTopic<T extends { topicId?: string | null }>(
  items: T[],
  topics: ClassroomTopic[]
): TopicGroup<T>[] {
  const sortedTopics = [...topics].sort((a, b) => (b.updateTime ?? "").localeCompare(a.updateTime ?? ""));
  const groups = new Map<string | null, TopicGroup<T>>();
  groups.set(null, { topicId: null, name: NO_TOPIC_NAME, items: [] });
  for (const topic of sortedTopics) {
    groups.set(topic.topicId, { topicId: topic.topicId, name: topic.name, items: [] });
  }

  for (const item of items) {
    const group = (item.topicId && groups.get(item.topicId)) || groups.get(null)!;
    group.items.push(item);
  }

  return [...groups.values()].filter((group) => group.items.length > 0);
}

export type TopicColumn = { topicId: string | null; name: string; shortName: string };

/** Número de ordem no nome do tópico ("Atividades 2º Bimestre" → 2). */
function topicOrdinal(name: string): number | null {
  const match = name.match(/(\d+)\s*[ºª°o]?\s*(bimestre|trimestre|semestre|unidade|etapa)/i) ?? name.match(/(\d+)\s*[ºª°]/);
  return match ? Number(match[1]) : null;
}

/** Rótulo curto para cabeçalho de tabela: "Atividades 2º Bimestre" → "2º bim.". */
function shortTopicName(name: string): string {
  const short = name
    .replace(/^atividades\s+(d[oa]s?\s+)?/i, "")
    .replace(/\bbimestre\b/i, "bim.")
    .replace(/\btrimestre\b/i, "trim.")
    .trim();
  return short || name;
}

/**
 * Colunas para uma tabela "por tópico", em ordem de leitura: tópicos numerados
 * (1º, 2º, 3º, 4º bimestre) em ordem crescente, depois os demais (Avaliações...)
 * por nome. Entram os tópicos que têm alguma atividade (courseWork) e os
 * numerados mesmo vazios (um 4º bimestre ainda sem atividade mostra "—").
 * Tópicos só de materiais ("Ementa", "Materiais", "Dicas...") ficam de fora:
 * não há entrega para medir neles. "Sem tópico" só entra se alguma atividade
 * estiver fora de um tópico conhecido.
 */
export function topicColumns(
  topics: ClassroomTopic[],
  items: { topicId?: string | null }[]
): TopicColumn[] {
  const known = new Set(topics.map((topic) => topic.topicId));
  const withWork = new Set(items.map((item) => item.topicId).filter(Boolean));
  const columns: TopicColumn[] = topics
    .filter((topic) => withWork.has(topic.topicId) || topicOrdinal(topic.name) !== null)
    .sort((a, b) => {
      const oa = topicOrdinal(a.name);
      const ob = topicOrdinal(b.name);
      if (oa !== null && ob !== null) return oa - ob;
      if (oa !== null) return -1;
      if (ob !== null) return 1;
      return a.name.localeCompare(b.name, "pt-BR");
    })
    .map((topic) => ({ topicId: topic.topicId, name: topic.name, shortName: shortTopicName(topic.name) }));

  if (items.some((item) => !item.topicId || !known.has(item.topicId))) {
    columns.push({ topicId: null, name: NO_TOPIC_NAME, shortName: NO_TOPIC_NAME });
  }
  return columns;
}

/** Chave de tópico usada nos mapas de contagem; tópico desconhecido = sem tópico. */
export function topicKey(topicId: string | null | undefined, topics: ClassroomTopic[]): string | null {
  return topicId && topics.some((topic) => topic.topicId === topicId) ? topicId : null;
}

export type EvaluationColumn = {
  /** id da atividade (courseWork) da avaliação. */
  id: string;
  /** "AV1", "AV2"... */
  label: string;
  title: string;
  topicId: string | null;
  maxPoints: number | null;
};

/** Número da avaliação no título da atividade ("AV3 - 02/10 - Avaliação" → 3). */
export function evaluationNumber(title: string): number | null {
  const match = title.match(/^\s*AV\s*0*(\d+)\b/i);
  return match ? Number(match[1]) : null;
}

/**
 * Atividades de avaliação (título começando com "AV1", "AV2"...), em ordem
 * crescente — AV1, AV2, AV3 e AV4 se existir —, para a tabela por aluno mostrar
 * a nota de cada uma. Se houver duas atividades com o mesmo número, fica a
 * primeira da lista.
 */
export function evaluationColumns(
  items: { id: string; title: string; topicId?: string | null; maxPoints?: number | null }[]
): EvaluationColumn[] {
  const byNumber = new Map<number, EvaluationColumn>();
  for (const item of items) {
    const n = evaluationNumber(item.title);
    if (n === null || byNumber.has(n)) continue;
    byNumber.set(n, {
      id: item.id,
      label: `AV${n}`,
      title: item.title,
      topicId: item.topicId ?? null,
      maxPoints: item.maxPoints ?? null,
    });
  }
  return [...byNumber.entries()].sort(([a], [b]) => a - b).map(([, column]) => column);
}
