import "server-only";
import { createClient } from "@/lib/supabase/server";
import { scoreConstructs } from "@/lib/mslq";
import { getActiveCourseForStudent } from "@/lib/studentData";
import { priorityConstruct } from "@/lib/studentChallenges";

export async function getLatestStudentScores(studentId: string) {
  const supabase = await createClient();
  const [{ data: application }, { data: questions }, course] = await Promise.all([
    supabase
      .from("mslq_applications")
      .select("*")
      .eq("student_id", studentId)
      .order("applied_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("mslq_questions").select("*"),
    getActiveCourseForStudent(studentId),
  ]);
  if (!application) return { application: null, course, scores: {}, priority: null };

  const { data: answers } = await supabase.from("mslq_answers").select("*").eq("application_id", application.id);
  const answerMap: Record<string, number> = {};
  for (const answer of answers ?? []) answerMap[answer.id_questao] = answer.valor;
  const scores = scoreConstructs(questions ?? [], answerMap);
  return {
    application,
    course,
    scores,
    priority: priorityConstruct(scores, course?.limite ?? 4),
  };
}

