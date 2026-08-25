import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { localDateKey, localWeekday } from "@/lib/studentSchedule";

export async function runStudentReminders(now = new Date()) {
  const admin = createAdminClient();
  const date = localDateKey(now);
  const weekday = localWeekday(now);
  const { data: goals, error } = await admin
    .from("study_goals")
    .select("id, student_id, titulo, dias_semana, horario, duracao_minutos, prazo, lembrete_ativo")
    .eq("status", "ativa")
    .eq("lembrete_ativo", true);
  if (error) throw error;

  const notifications = (goals ?? []).flatMap((goal) => {
    const rows = [];
    if (goal.dias_semana.includes(weekday)) {
      const scheduledFor = goal.horario
        ? new Date(`${date}T${goal.horario.slice(0, 8)}-03:00`).toISOString()
        : now.toISOString();
      rows.push({
        student_id: goal.student_id,
        kind: "agenda" as const,
        titulo: "Estudo planejado para hoje",
        corpo: `${goal.horario?.slice(0, 5) ?? "Horário flexível"} · ${goal.titulo}${goal.duracao_minutos ? ` · ${goal.duracao_minutos} min` : ""}`,
        href: `/aluno/sessao?goal=${goal.id}`,
        scheduled_for: scheduledFor,
        dedupe_key: `agenda:${goal.id}:${date}`,
      });
    }
    if (goal.prazo === date) {
      rows.push({
        student_id: goal.student_id,
        kind: "prazo" as const,
        titulo: "Sua meta vence hoje",
        corpo: `Revise ou registre como foi: ${goal.titulo}`,
        href: "/aluno/metas",
        scheduled_for: now.toISOString(),
        dedupe_key: `prazo:${goal.id}:${date}`,
      });
    }
    return rows;
  });

  if (notifications.length > 0) {
    const { error: insertError } = await admin
      .from("student_notifications")
      .upsert(notifications, { onConflict: "dedupe_key", ignoreDuplicates: true });
    if (insertError) throw insertError;
  }
  return { date, goalsChecked: goals?.length ?? 0, notificationsPrepared: notifications.length };
}

