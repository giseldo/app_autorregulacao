import { describe, expect, it } from "vitest";
import { calculateStudentClassroomMetrics } from "./studentClassroomMetrics";

const courseWork = [
  {
    id: "a1",
    title: "Atividade entregue",
    state: "PUBLISHED",
    maxPoints: 100,
    dueDate: { year: 2026, month: 8, day: 20 },
  },
  {
    id: "a2",
    title: "Atividade atrasada",
    state: "PUBLISHED",
    maxPoints: 20,
    dueDate: { year: 2026, month: 8, day: 21 },
  },
  {
    id: "rascunho",
    title: "Rascunho do professor",
    state: "DRAFT",
  },
];

describe("dashboard individual do Google Sala de Aula", () => {
  it("calcula a nota proporcional somente pelas atividades entregues", () => {
    const metrics = calculateStudentClassroomMetrics({
      courseWork,
      submissions: [
        { id: "s1", courseWorkId: "a1", state: "RETURNED", assignedGrade: 80 },
        { id: "s2", courseWorkId: "a2", state: "CREATED" },
        { id: "s3", courseWorkId: "rascunho", state: "CREATED" },
      ],
      announcements: [],
      studentGoogleId: "aluno-1",
      now: new Date("2026-08-25T12:00:00-03:00"),
    });

    expect(metrics.totalActivities).toBe(2);
    expect(metrics.completedCount).toBe(1);
    expect(metrics.pendingCount).toBe(1);
    expect(metrics.overdueCount).toBe(1);
    expect(metrics.deliveryScore).toBe(5);
    expect(metrics.classroomGradeAverage).toBe(8);
    expect(metrics.activities[0].status).toBe("atrasada");
  });

  it("atribui nota máxima quando todas as atividades foram entregues", () => {
    const metrics = calculateStudentClassroomMetrics({
      courseWork,
      submissions: [
        { id: "s1", courseWorkId: "a1", state: "TURNED_IN" },
        { id: "s2", courseWorkId: "a2", state: "RETURNED", late: true },
      ],
      announcements: [],
      studentGoogleId: "aluno-1",
      now: new Date("2026-08-25T12:00:00-03:00"),
    });

    expect(metrics.deliveryScore).toBe(10);
    expect(metrics.completedCount).toBe(2);
    expect(metrics.deliveredLateCount).toBe(1);
  });

  it("não mostra rascunhos nem avisos individuais de outros alunos", () => {
    const metrics = calculateStudentClassroomMetrics({
      courseWork: [],
      submissions: [],
      announcements: [
        { id: "geral", text: "Aviso para a turma", state: "PUBLISHED", assigneeMode: "ALL_STUDENTS" },
        {
          id: "meu",
          text: "Aviso individual",
          state: "PUBLISHED",
          assigneeMode: "INDIVIDUAL_STUDENTS",
          individualStudentsOptions: { studentIds: ["aluno-1"] },
        },
        {
          id: "outro",
          text: "Aviso de outro aluno",
          state: "PUBLISHED",
          assigneeMode: "INDIVIDUAL_STUDENTS",
          individualStudentsOptions: { studentIds: ["aluno-2"] },
        },
        { id: "rascunho", text: "Rascunho", state: "DRAFT" },
      ],
      studentGoogleId: "aluno-1",
    });

    expect(metrics.totalAnnouncements).toBe(2);
    expect(metrics.announcements.map((announcement) => announcement.id)).toEqual(["geral", "meu"]);
  });
});
