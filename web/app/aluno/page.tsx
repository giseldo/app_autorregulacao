import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getActiveCourseForStudent } from "@/lib/studentData";
import { getOpenRoundForCourse, ROUND_LABEL } from "@/lib/rounds";
import { getGoalsForStudent } from "@/lib/goals";
import { chooseStudentNextAction } from "@/lib/studentJourney";
import { localDateKey, localWeekday, STUDY_WEEK_DAYS, weekStartKey } from "@/lib/studentSchedule";
import { WeeklyReviewPanel } from "@/components/WeeklyReviewPanel";
import { markNotificationRead } from "@/app/actions/journey";
import { constructDef } from "@/lib/mslq";

function percent(value: number) {
  return `${Math.round(value * 100)}%`;
}

export default async function StudentWeekPage() {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();
  const course = await getActiveCourseForStudent(profile.id);
  const weekStart = weekStartKey();
  const weekStartIso = `${weekStart}T00:00:00-03:00`;
  const weekStartTime = new Date(weekStartIso).getTime();
  const today = localDateKey();
  const weekday = localWeekday();

  const [
    goals,
    openRound,
    { data: applications },
    { data: recommendations },
    { data: reads },
    { data: sessions },
    { data: challenges },
    { data: notifications },
    { data: review },
  ] = await Promise.all([
    getGoalsForStudent(profile.id),
    course ? getOpenRoundForCourse(course.id).then((round) => round ? { round, courseId: course.id } : null) : Promise.resolve(null),
    supabase
      .from("mslq_applications")
      .select("id, round_id")
      .eq("student_id", profile.id)
      .order("applied_at", { ascending: false }),
    supabase.from("recommendations").select("id"),
    supabase.from("recommendation_reads").select("recommendation_id").eq("student_id", profile.id),
    supabase
      .from("study_sessions")
      .select("*")
      .eq("student_id", profile.id)
      .order("started_at", { ascending: false })
      .limit(30),
    supabase
      .from("student_challenges")
      .select("*")
      .eq("student_id", profile.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("student_notifications")
      .select("*")
      .eq("student_id", profile.id)
      .is("read_at", null)
      .lte("scheduled_for", new Date().toISOString())
      .order("scheduled_for", { ascending: false })
      .limit(6),
    course
      ? supabase
          .from("weekly_reviews")
          .select("*")
          .eq("student_id", profile.id)
          .eq("course_id", course.id)
          .eq("week_start", weekStart)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  const activeGoals = goals.filter(({ goal }) => goal.status === "ativa");
  const scheduledToday = activeGoals.filter(({ goal }) => goal.dias_semana.includes(weekday) || goal.prazo === today);
  const activeChallenges = (challenges ?? []).filter((challenge) => challenge.status === "ativa");
  const activeSession = (sessions ?? []).find((session) => session.status === "em_andamento") ?? null;
  const weekSessions = (sessions ?? []).filter(
    (session) =>
      session.status === "concluida" &&
      session.completed_at &&
      new Date(session.completed_at).getTime() >= weekStartTime
  );
  const weekMinutes = weekSessions.reduce((sum, session) => sum + (session.duracao_real_minutos ?? 0), 0);
  const weekCheckins = goals
    .flatMap(({ checkins }) => checkins)
    .filter((checkin) => new Date(checkin.created_at).getTime() >= weekStartTime);
  const adherence = weekCheckins.length
    ? weekCheckins.filter((checkin) => checkin.cumpriu).length / weekCheckins.length
    : null;
  const readIds = new Set((reads ?? []).map((read) => read.recommendation_id));
  const unreadRecommendations = (recommendations ?? []).filter((recommendation) => !readIds.has(recommendation.id)).length;
  const openRoundPending = Boolean(
    openRound && !(applications ?? []).some((application) => application.round_id === openRound.round.id)
  );
  const nextAction = chooseStudentNextAction({
    hasApplication: Boolean(applications?.length),
    openRoundPending,
    activeSessionId: activeSession?.id ?? null,
    unreadRecommendations,
    scheduledGoalsToday: scheduledToday.length,
    activeChallenges: activeChallenges.length,
    activeGoals: activeGoals.length,
    weeklyReviewPending: !review,
  });

  return (
    <>
      <div className="page-header student-week-header">
        <div>
          <span className="page-eyebrow">Seu ciclo de autorregulação</span>
          <h2>Minha Semana 👋</h2>
          <p>Olá, {profile.name.split(" ")[0]}. Veja o próximo passo e acompanhe o que você colocou em prática.</p>
        </div>
        <Link href="/aluno/sessao" className="btn btn-secondary">⏱️ Iniciar sessão</Link>
      </div>

      <section className={`next-action-card tone-${nextAction.tone}`}>
        <div className="next-action-icon">{nextAction.icon}</div>
        <div className="next-action-copy">
          <span>Seu próximo passo</span>
          <h3>{nextAction.title}</h3>
          <p>{nextAction.description}</p>
        </div>
        <Link href={nextAction.href} className="btn btn-primary">{nextAction.cta} →</Link>
      </section>

      {openRoundPending && openRound && (
        <div className="alert alert-info mb-4">
          <span>📋</span><div><strong>{ROUND_LABEL[openRound.round.round]}:</strong> {openRound.round.name} está aberta na sua turma.</div>
        </div>
      )}

      <div className="journey-stats mb-4">
        <div className="journey-stat"><span>🎯</span><strong>{activeGoals.length}</strong><small>metas ativas</small></div>
        <div className="journey-stat"><span>⏱️</span><strong>{weekMinutes}</strong><small>minutos estudados</small></div>
        <div className="journey-stat"><span>✅</span><strong>{adherence == null ? "—" : percent(adherence)}</strong><small>aderência na semana</small></div>
        <div className="journey-stat"><span>🧪</span><strong>{activeChallenges.length}</strong><small>desafios ativos</small></div>
      </div>

      <div className="grid-2 mb-4">
        <section className="card">
          <div className="card-header"><h3>📅 Agenda da semana</h3><Link href="/aluno/metas" className="text-xs">Ajustar</Link></div>
          <div className="card-body week-agenda">
            {activeGoals.every(({ goal }) => goal.dias_semana.length === 0) ? (
              <div className="empty-inline"><p>Nenhuma meta tem dias definidos.</p><Link href="/aluno/metas" className="btn btn-secondary btn-sm">Planejar agora</Link></div>
            ) : STUDY_WEEK_DAYS.map((day) => {
              const planned = activeGoals.filter(({ goal }) => goal.dias_semana.includes(day.value));
              return (
                <div key={day.value} className={`agenda-day ${day.value === weekday ? "is-today" : ""}`}>
                  <div className="agenda-day-name"><strong>{day.short}</strong>{day.value === weekday && <span>hoje</span>}</div>
                  <div className="agenda-day-items">
                    {planned.length === 0 ? <span className="text-xs text-muted">—</span> : planned.map(({ goal }) => (
                      <Link href={`/aluno/sessao?goal=${goal.id}`} key={goal.id}>
                        <strong>{goal.horario?.slice(0, 5) ?? "flexível"}</strong> {goal.titulo}
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="card">
          <div className="card-header"><h3>🔔 Lembretes</h3></div>
          <div className="card-body">
            {notifications?.length ? notifications.map((notification) => (
              <div className="notification-item" key={notification.id}>
                <Link href={notification.href}>
                  <strong>{notification.titulo}</strong><span>{notification.corpo}</span>
                </Link>
                <form action={markNotificationRead}>
                  <input type="hidden" name="notification_id" value={notification.id} />
                  <button type="submit" aria-label="Marcar lembrete como lido">×</button>
                </form>
              </div>
            )) : (
              <div className="empty-inline"><span>🔕</span><p>Nenhum lembrete pendente.</p></div>
            )}
            {scheduledToday.map(({ goal }) => (
              <div className="notification-item is-today" key={`today-${goal.id}`}>
                <Link href={`/aluno/sessao?goal=${goal.id}`}>
                  <strong>Estudo planejado para hoje</strong>
                  <span>{goal.horario?.slice(0, 5) ?? "Horário flexível"} · {goal.titulo}</span>
                </Link>
              </div>
            ))}
          </div>
        </section>
      </div>

      {activeChallenges.length > 0 && (
        <section className="card mb-4">
          <div className="card-header"><h3>🧪 Experimento em andamento</h3><Link href="/aluno/desafios" className="text-xs">Ver todos</Link></div>
          <div className="card-body">
            {activeChallenges.slice(0, 2).map((challenge) => {
              const def = constructDef(challenge.constructo);
              return (
                <div className="dashboard-challenge" key={challenge.id}>
                  <span>{def?.icon ?? "🧪"}</span><div><strong>{challenge.titulo}</strong><p>{challenge.instrucoes}</p></div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="card" id="revisao-semanal">
        <div className="card-body">
          <WeeklyReviewPanel review={review ?? null} />
        </div>
      </section>
    </>
  );
}
