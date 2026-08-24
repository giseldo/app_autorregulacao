"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ACTIVE_STUDENT_COURSE_COOKIE } from "@/lib/studentData";

/** Troca a turma ativa do aluno (mesmo mecanismo de switchActiveCourse do
 * professor). Só aceita turma em que ele esteja de fato matriculado. */
export async function switchActiveStudentCourse(formData: FormData): Promise<void> {
  const { profile } = await requireProfile("aluno");
  const courseId = (formData.get("course_id") as string) || "";

  const supabase = await createClient();
  const { data: enrollment } = await supabase
    .from("enrollments")
    .select("course_id")
    .eq("student_id", profile.id)
    .eq("course_id", courseId)
    .maybeSingle();

  if (!enrollment) return;

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_STUDENT_COURSE_COOKIE, courseId, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });

  revalidatePath("/aluno", "layout");
}
