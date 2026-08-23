import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { GoalCheckin, StudyGoal } from "@/lib/supabase/types";

export interface GoalWithCheckins {
  goal: StudyGoal;
  checkins: GoalCheckin[];
  /** Proporção de check-ins cumpridos; null enquanto não houver nenhum. */
  aderencia: number | null;
}

/** Metas de um aluno com os check-ins de cada uma, mais recentes primeiro.
 *
 * Devolve lista vazia (em vez de estourar) num banco onde a migration 0013
 * ainda não rodou — a tela então mostra o estado vazio normal, e o resto do
 * app segue funcionando.
 */
export async function getGoalsForStudent(studentId: string): Promise<GoalWithCheckins[]> {
  const supabase = await createClient();

  const { data: goals } = await supabase
    .from("study_goals")
    .select("*")
    .eq("student_id", studentId)
    .order("created_at", { ascending: false });

  if (!goals || goals.length === 0) return [];

  const { data: checkins } = await supabase
    .from("goal_checkins")
    .select("*")
    .in(
      "goal_id",
      goals.map((g) => g.id)
    )
    .order("created_at", { ascending: false });

  return goals.map((goal) => {
    const doGoal = (checkins ?? []).filter((c) => c.goal_id === goal.id);
    return {
      goal,
      checkins: doGoal,
      aderencia: doGoal.length ? doGoal.filter((c) => c.cumpriu).length / doGoal.length : null,
    };
  });
}
