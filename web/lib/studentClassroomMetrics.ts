import { localDateKey } from "@/lib/studentSchedule";
import { groupByTopic, type ClassroomTopic, type TopicGroup } from "@/lib/classroomTopics";

const DELIVERED_STATES = new Set(["TURNED_IN", "RETURNED"]);

export type ClassroomWorkInput = {
  id: string;
  title: string;
  workType?: string;
  state?: string;
  maxPoints?: number;
  topicId?: string;
  dueDate?: { year: number; month: number; day: number };
  alternateLink?: string;
};

export type ClassroomSubmissionInput = {
  id: string;
  courseWorkId: string;
  state?: string;
  late?: boolean;
  assignedGrade?: number;
  updateTime?: string;
};

export type ClassroomAnnouncementInput = {
  id: string;
  text?: string;
  state?: string;
  assigneeMode?: "ALL_STUDENTS" | "INDIVIDUAL_STUDENTS";
  individualStudentsOptions?: { studentIds?: string[] };
  creationTime?: string;
  alternateLink?: string;
};

export type StudentClassroomActivityStatus =
  | "entregue"
  | "entregue_atraso"
  | "pendente"
  | "atrasada";

export type StudentClassroomActivity = {
  id: string;
  submissionId: string;
  title: string;
  workType: string | null;
  topicId: string | null;
  dueDate: string | null;
  alternateLink: string | null;
  status: StudentClassroomActivityStatus;
  assignedGrade: number | null;
  maxPoints: number | null;
  updatedAt: string | null;
};

export type StudentClassroomAnnouncement = {
  id: string;
  text: string;
  creationTime: string | null;
  alternateLink: string | null;
};

export type StudentClassroomMetrics = {
  totalActivities: number;
  completedCount: number;
  pendingCount: number;
  overdueCount: number;
  deliveredLateCount: number;
  deliveryRate: number;
  deliveryScore: number | null;
  classroomGradeAverage: number | null;
  totalAnnouncements: number;
  activities: StudentClassroomActivity[];
  /** As mesmas atividades, agrupadas pelos tópicos da turma no Classroom. */
  activityGroups: TopicGroup<StudentClassroomActivity>[];
  announcements: StudentClassroomAnnouncement[];
};

function dateKey(dueDate?: { year: number; month: number; day: number }): string | null {
  if (!dueDate) return null;
  return `${dueDate.year}-${String(dueDate.month).padStart(2, "0")}-${String(dueDate.day).padStart(2, "0")}`;
}

function statusRank(status: StudentClassroomActivityStatus) {
  if (status === "atrasada") return 0;
  if (status === "pendente") return 1;
  if (status === "entregue_atraso") return 2;
  return 3;
}

/**
 * Constrói apenas o recorte individual que pode ser mostrado ao estudante.
 * A nota de entrega é deliberadamente simples: entregues / atribuídas × 10.
 */
export function calculateStudentClassroomMetrics({
  courseWork,
  submissions,
  announcements,
  topics = [],
  studentGoogleId,
  now = new Date(),
}: {
  courseWork: ClassroomWorkInput[];
  submissions: ClassroomSubmissionInput[];
  announcements: ClassroomAnnouncementInput[];
  topics?: ClassroomTopic[];
  studentGoogleId: string;
  now?: Date;
}): StudentClassroomMetrics {
  const today = localDateKey(now);
  const publishedWork = new Map(
    courseWork.filter((work) => !work.state || work.state === "PUBLISHED").map((work) => [work.id, work])
  );

  const activities = submissions
    .map((submission): StudentClassroomActivity | null => {
      const work = publishedWork.get(submission.courseWorkId);
      if (!work) return null;

      const delivered = submission.state ? DELIVERED_STATES.has(submission.state) : false;
      const dueDate = dateKey(work.dueDate);
      const late = Boolean(submission.late) || (!delivered && dueDate !== null && dueDate < today);
      const status: StudentClassroomActivityStatus = delivered
        ? late
          ? "entregue_atraso"
          : "entregue"
        : late
          ? "atrasada"
          : "pendente";

      return {
        id: work.id,
        submissionId: submission.id,
        title: work.title,
        workType: work.workType ?? null,
        topicId: work.topicId ?? null,
        dueDate,
        alternateLink: work.alternateLink ?? null,
        status,
        assignedGrade: submission.assignedGrade ?? null,
        maxPoints: work.maxPoints ?? null,
        updatedAt: submission.updateTime ?? null,
      };
    })
    .filter((activity): activity is StudentClassroomActivity => activity !== null)
    .sort((a, b) => {
      const byStatus = statusRank(a.status) - statusRank(b.status);
      if (byStatus !== 0) return byStatus;
      const byDueDate = (a.dueDate ?? "9999-12-31").localeCompare(b.dueDate ?? "9999-12-31");
      return byDueDate || a.title.localeCompare(b.title, "pt-BR");
    });

  const completedCount = activities.filter(
    (activity) => activity.status === "entregue" || activity.status === "entregue_atraso"
  ).length;
  const pendingCount = activities.length - completedCount;
  const overdueCount = activities.filter((activity) => activity.status === "atrasada").length;
  const deliveredLateCount = activities.filter((activity) => activity.status === "entregue_atraso").length;
  const deliveryRate = activities.length ? completedCount / activities.length : 0;

  const normalizedGrades = activities.flatMap((activity) =>
    activity.assignedGrade !== null && activity.maxPoints !== null && activity.maxPoints > 0
      ? [Math.min(10, Math.max(0, (activity.assignedGrade / activity.maxPoints) * 10))]
      : []
  );

  const visibleAnnouncements = announcements
    .filter((announcement) => !announcement.state || announcement.state === "PUBLISHED")
    .filter(
      (announcement) =>
        announcement.assigneeMode !== "INDIVIDUAL_STUDENTS" ||
        (announcement.individualStudentsOptions?.studentIds ?? []).includes(studentGoogleId)
    )
    .sort((a, b) => (b.creationTime ?? "").localeCompare(a.creationTime ?? ""));

  return {
    totalActivities: activities.length,
    completedCount,
    pendingCount,
    overdueCount,
    deliveredLateCount,
    deliveryRate,
    deliveryScore: activities.length ? Number((deliveryRate * 10).toFixed(1)) : null,
    classroomGradeAverage: normalizedGrades.length
      ? Number((normalizedGrades.reduce((sum, grade) => sum + grade, 0) / normalizedGrades.length).toFixed(1))
      : null,
    totalAnnouncements: visibleAnnouncements.length,
    activities,
    activityGroups: groupByTopic(activities, topics),
    announcements: visibleAnnouncements.slice(0, 5).map((announcement) => ({
      id: announcement.id,
      text: announcement.text?.trim() || "Aviso sem texto",
      creationTime: announcement.creationTime ?? null,
      alternateLink: announcement.alternateLink ?? null,
    })),
  };
}
