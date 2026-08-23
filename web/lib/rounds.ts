import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ApplicationRound } from "@/lib/supabase/types";

export const ROUND_LABEL: Record<ApplicationRound["round"], string> = {
  pre: "Pré-teste",
  pos: "Pós-teste",
  extra: "3ª aplicação",
};

/** Uma rodada está aberta quando já começou e ainda não fechou. */
export function isOpen(round: ApplicationRound, now = new Date()): boolean {
  const opened = new Date(round.opens_at) <= now;
  const closed = round.closes_at != null && new Date(round.closes_at) <= now;
  return opened && !closed;
}

export async function listRoundsForCourse(courseId: string): Promise<ApplicationRound[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("application_rounds")
    .select("*")
    .eq("course_id", courseId)
    .order("opens_at", { ascending: false });
  return data ?? [];
}

/** Rodada aberta da turma (a que começou mais recentemente, se houver mais de
 * uma). null quando não há nenhuma — o aluno segue podendo responder por conta
 * própria, a resposta é que não fica marcada como pré/pós. */
export async function getOpenRoundForCourse(courseId: string): Promise<ApplicationRound | null> {
  const nowIso = new Date().toISOString();
  const supabase = await createClient();
  const { data } = await supabase
    .from("application_rounds")
    .select("*")
    .eq("course_id", courseId)
    .lte("opens_at", nowIso)
    .or(`closes_at.is.null,closes_at.gt.${nowIso}`)
    .order("opens_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ?? null;
}

/** Rodada aberta da turma em que o aluno está matriculado. */
export async function getOpenRoundForStudent(
  studentId: string
): Promise<{ round: ApplicationRound; courseId: string } | null> {
  const supabase = await createClient();
  const { data: enrollment } = await supabase
    .from("enrollments")
    .select("course_id")
    .eq("student_id", studentId)
    .limit(1)
    .maybeSingle();

  if (!enrollment?.course_id) return null;
  const round = await getOpenRoundForCourse(enrollment.course_id);
  return round ? { round, courseId: enrollment.course_id } : null;
}

export interface RoundParticipant {
  studentId: string | null;
  name: string;
  email: string;
  respondeu: boolean;
}

export interface RoundOverview {
  round: ApplicationRound;
  aberta: boolean;
  responderam: number;
  total: number;
  participantes: RoundParticipant[];
}

/**
 * Progresso de cada rodada da turma: quem já respondeu e quem falta.
 *
 * A lista de gente vem de enrollments (aluno que já logou) somada ao
 * course_roster de quem ainda não logou — o mesmo par que getCourseOverview
 * usa, mas sem carregar respostas item a item, que aqui não fazem falta.
 */
export async function getRoundsOverview(courseId: string): Promise<RoundOverview[]> {
  const supabase = await createClient();

  const [rounds, { data: enrollments }, { data: roster }] = await Promise.all([
    listRoundsForCourse(courseId),
    supabase.from("enrollments").select("student_id, profiles(id, name, email)").eq("course_id", courseId),
    supabase.from("course_roster").select("email, name").eq("course_id", courseId),
  ]);

  if (rounds.length === 0) return [];

  const { data: applications } = await supabase
    .from("mslq_applications")
    .select("round_id, student_id")
    .in(
      "round_id",
      rounds.map((r) => r.id)
    );

  const matriculados = (enrollments ?? [])
    .map((e) => (e as unknown as { profiles: { id: string; name: string; email: string } | null }).profiles)
    .filter((p): p is { id: string; name: string; email: string } => p !== null);

  const emailsMatriculados = new Set(matriculados.map((p) => p.email));
  const pendentes = (roster ?? []).filter((r) => !emailsMatriculados.has(r.email));

  const now = new Date();
  return rounds.map((round) => {
    const respondentes = new Set(
      (applications ?? []).filter((a) => a.round_id === round.id && a.student_id).map((a) => a.student_id as string)
    );

    const participantes: RoundParticipant[] = [
      ...matriculados.map((p) => ({
        studentId: p.id,
        name: p.name,
        email: p.email,
        respondeu: respondentes.has(p.id),
      })),
      // Quem está no roster do Classroom mas nunca logou no app não tem como
      // ter respondido dentro dele.
      ...pendentes.map((r) => ({ studentId: null, name: r.name, email: r.email, respondeu: false })),
    ].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

    return {
      round,
      aberta: isOpen(round, now),
      responderam: participantes.filter((p) => p.respondeu).length,
      total: participantes.length,
      participantes,
    };
  });
}
