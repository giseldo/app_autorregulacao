import "server-only";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import type { Course } from "@/lib/supabase/types";

/** Espelha ACTIVE_COURSE_COOKIE do professor (lib/professorData.ts), com nome
 * próprio porque um mesmo navegador pode ter as duas sessões em momentos
 * diferentes — e trocar de papel não deve arrastar a turma do outro lado. */
export const ACTIVE_STUDENT_COURSE_COOKIE = "active_student_course_id";

/** Turmas em que o aluno está matriculado, da matrícula mais recente para a
 * mais antiga — a primeira é a turma ativa por padrão. */
export async function listCoursesForStudent(studentId: string): Promise<Course[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("enrollments")
    .select("created_at, courses(*)")
    .eq("student_id", studentId)
    .order("created_at", { ascending: false });

  return (data ?? [])
    .map((e) => (e as unknown as { courses: Course | null }).courses)
    .filter((c): c is Course => c !== null);
}

/**
 * Turma "ativa" do aluno: a matrícula mais recente por padrão, ou a escolhida
 * no seletor da barra lateral (cookie), desde que ele realmente esteja
 * matriculado nela.
 *
 * Existe porque um aluno pode estar em várias turmas do Classroom, e cada
 * turma tem o seu próprio limite, a sua rodada aberta e os seus colegas. Antes
 * disso o app resolvia a turma com `.limit(1)` sem `order`, o que devolvia uma
 * turma arbitrária — podendo inclusive variar entre requisições.
 */
export async function getActiveCourseForStudent(studentId: string): Promise<Course | null> {
  const courses = await listCoursesForStudent(studentId);
  if (courses.length === 0) return null;

  const cookieStore = await cookies();
  const escolhida = cookieStore.get(ACTIVE_STUDENT_COURSE_COOKIE)?.value;
  return courses.find((c) => c.id === escolhida) ?? courses[0];
}
