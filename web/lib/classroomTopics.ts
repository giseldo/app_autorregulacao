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
