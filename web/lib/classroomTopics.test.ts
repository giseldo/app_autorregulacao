import { describe, expect, it } from "vitest";
import { evaluationColumns, evaluationNumber, groupByTopic, NO_TOPIC_NAME, topicColumns } from "./classroomTopics";

const topics = [
  { topicId: "b1", name: "Atividades 1º Bimestre", updateTime: "2026-03-01T00:00:00Z" },
  { topicId: "av", name: "Avaliações", updateTime: "2026-09-01T00:00:00Z" },
  { topicId: "b2", name: "Atividades 2º Bimestre", updateTime: "2026-06-01T00:00:00Z" },
  { topicId: "b3", name: "Atividades 3º Bimestre", updateTime: "2026-08-01T00:00:00Z" },
];

describe("groupByTopic", () => {
  it("agrupa na ordem do Classroom e descarta tópicos vazios", () => {
    const groups = groupByTopic(
      [
        { id: "a6", topicId: "b1" },
        { id: "av1", topicId: "av" },
        { id: "a7", topicId: "b1" },
        { id: "b1", topicId: "b2" },
      ],
      topics
    );

    expect(groups.map((g) => g.name)).toEqual(["Avaliações", "Atividades 2º Bimestre", "Atividades 1º Bimestre"]);
    expect(groups[2].items.map((i) => i.id)).toEqual(["a6", "a7"]);
  });

  it("põe atividades sem tópico, ou com tópico desconhecido, no grupo Sem tópico, primeiro", () => {
    const groups = groupByTopic(
      [
        { id: "x", topicId: "b2" },
        { id: "y" },
        { id: "z", topicId: "apagado" },
      ],
      topics
    );

    expect(groups[0]).toMatchObject({ topicId: null, name: NO_TOPIC_NAME });
    expect(groups[0].items.map((i) => i.id)).toEqual(["y", "z"]);
  });

  it("sem tópicos carregados, devolve um único grupo com tudo", () => {
    const groups = groupByTopic([{ id: "a", topicId: "b1" }, { id: "b" }], []);
    expect(groups).toHaveLength(1);
    expect(groups[0].items).toHaveLength(2);
  });
});

describe("topicColumns", () => {
  it("ordena 1º a 4º bimestre e depois Avaliações, com rótulo curto", () => {
    const columns = topicColumns(
      [...topics, { topicId: "b4", name: "Atividades 4º Bimestre" }],
      [{ topicId: "b1" }, { topicId: "av" }]
    );
    expect(columns.map((c) => c.shortName)).toEqual(["1º bim.", "2º bim.", "3º bim.", "4º bim.", "Avaliações"]);
  });

  it("deixa de fora tópicos só de materiais, mas mantém bimestre vazio", () => {
    const columns = topicColumns(
      [
        ...topics,
        { topicId: "dicas", name: "Dicas de Autorregulação" },
        { topicId: "ementa", name: "Ementa" },
        { topicId: "mat", name: "Materiais" },
      ],
      [{ topicId: "av" }]
    );
    expect(columns.map((c) => c.shortName)).toEqual(["1º bim.", "2º bim.", "3º bim.", "Avaliações"]);
  });

  it("acrescenta Sem tópico só quando há atividade fora dos tópicos", () => {
    expect(topicColumns(topics, [{ topicId: "b1" }]).some((c) => c.topicId === null)).toBe(false);
    expect(topicColumns(topics, [{ topicId: null }]).at(-1)).toMatchObject({ topicId: null, name: NO_TOPIC_NAME });
  });
});

describe("evaluationColumns", () => {
  it("lê AV1..AV4 do título e ordena pelo número", () => {
    const columns = evaluationColumns([
      { id: "x3", title: "AV3 - 02/10 - Avaliação", topicId: "av", maxPoints: 10 },
      { id: "x2", title: "AV2 - 07/08 - Avaliação", topicId: "av" },
      { id: "e1", title: "Exercício de revisão", topicId: "av" },
      { id: "x1", title: "av 1 - 22/05", topicId: "av" },
      { id: "dup", title: "AV1 - reposição", topicId: "av" },
    ]);
    expect(columns.map((c) => [c.label, c.id])).toEqual([
      ["AV1", "x1"],
      ["AV2", "x2"],
      ["AV3", "x3"],
    ]);
    expect(columns[2].maxPoints).toBe(10);
    expect(columns[1].maxPoints).toBeNull();
  });

  it("não confunde palavras que começam com AV", () => {
    expect(evaluationNumber("Avaliação diagnóstica")).toBeNull();
    expect(evaluationNumber("AV10 final")).toBe(10);
  });
});
