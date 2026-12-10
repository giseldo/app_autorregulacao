import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Course } from "@/lib/supabase/types";
import {
  getTeacherAccessToken,
  listAnnouncements,
  listCourseWork,
  listStudentSubmissionsForUser,
  listTopics,
} from "@/lib/google/classroom";
import {
  calculateStudentClassroomMetrics,
  type StudentClassroomMetrics,
} from "@/lib/studentClassroomMetrics";

export class StudentClassroomUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StudentClassroomUnavailableError";
  }
}

/**
 * Camada de acesso individual ao Classroom. Revalida a matrícula com o cliente
 * autenticado e só então usa o token do professor e o identificador Google do
 * próprio aluno. O retorno já é um DTO sem token, roster ou dados de colegas.
 */
export async function getStudentClassroomDashboard({
  studentId,
  studentEmail,
  course,
}: {
  studentId: string;
  studentEmail: string;
  course: Course;
}): Promise<StudentClassroomMetrics> {
  const supabase = await createClient();
  const { data: enrollment, error: enrollmentError } = await supabase
    .from("enrollments")
    .select("course_id")
    .eq("course_id", course.id)
    .eq("student_id", studentId)
    .maybeSingle();

  if (enrollmentError || !enrollment) {
    throw new StudentClassroomUnavailableError("Você não está matriculado nesta turma.");
  }

  const admin = createAdminClient();
  const [rosterResult, token] = await Promise.all([
    admin
      .from("course_roster")
      .select("google_user_id")
      .eq("course_id", course.id)
      .eq("email", studentEmail)
      .maybeSingle(),
    getTeacherAccessToken(course.teacher_id).catch(() => null),
  ]);
  const rosterMember = rosterResult.data;

  if (!rosterMember?.google_user_id) {
    throw new StudentClassroomUnavailableError(
      "Seu cadastro ainda não foi localizado na turma do Google Sala de Aula. Peça ao professor para sincronizar a turma novamente."
    );
  }

  if (!token) {
    throw new StudentClassroomUnavailableError(
      "O professor precisa autorizar novamente a integração com o Google Sala de Aula."
    );
  }

  try {
    const [courseWork, submissions, announcements, topics] = await Promise.all([
      listCourseWork(token, course.google_course_id),
      listStudentSubmissionsForUser(token, course.google_course_id, rosterMember.google_user_id),
      listAnnouncements(token, course.google_course_id),
      listTopics(token, course.google_course_id),
    ]);

    return calculateStudentClassroomMetrics({
      courseWork,
      submissions,
      announcements,
      topics,
      studentGoogleId: rosterMember.google_user_id,
    });
  } catch {
    throw new StudentClassroomUnavailableError(
      "Não foi possível atualizar os dados do Google Sala de Aula agora. O professor pode precisar autorizar novamente a integração."
    );
  }
}
