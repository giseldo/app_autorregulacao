export const STUDY_WEEK_DAYS = [
  { value: 1, short: "Seg", label: "Segunda" },
  { value: 2, short: "Ter", label: "Terça" },
  { value: 3, short: "Qua", label: "Quarta" },
  { value: 4, short: "Qui", label: "Quinta" },
  { value: 5, short: "Sex", label: "Sexta" },
  { value: 6, short: "Sáb", label: "Sábado" },
  { value: 0, short: "Dom", label: "Domingo" },
] as const;

export const APP_TIME_ZONE = "America/Sao_Paulo";

function localParts(date: Date, timeZone = APP_TIME_ZONE) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value);
  return { year: value("year"), month: value("month"), day: value("day") };
}

export function localDateKey(date = new Date(), timeZone = APP_TIME_ZONE): string {
  const { year, month, day } = localParts(date, timeZone);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function localWeekday(date = new Date(), timeZone = APP_TIME_ZONE): number {
  const { year, month, day } = localParts(date, timeZone);
  return new Date(Date.UTC(year, month - 1, day, 12)).getUTCDay();
}

/** Segunda-feira da semana local, no formato da coluna Postgres `date`. */
export function weekStartKey(date = new Date(), timeZone = APP_TIME_ZONE): string {
  const { year, month, day } = localParts(date, timeZone);
  const local = new Date(Date.UTC(year, month - 1, day, 12));
  const offset = (local.getUTCDay() + 6) % 7;
  local.setUTCDate(local.getUTCDate() - offset);
  return local.toISOString().slice(0, 10);
}

export function scheduleSummary(goal: {
  dias_semana: number[];
  horario: string | null;
  duracao_minutos: number | null;
  local_estudo: string | null;
}): string | null {
  if (goal.dias_semana.length === 0 && !goal.horario && !goal.duracao_minutos && !goal.local_estudo) return null;
  const days = STUDY_WEEK_DAYS.filter((day) => goal.dias_semana.includes(day.value)).map((day) => day.short);
  return [
    days.length ? days.join(", ") : null,
    goal.horario ? goal.horario.slice(0, 5) : null,
    goal.duracao_minutos ? `${goal.duracao_minutos} min` : null,
    goal.local_estudo || null,
  ]
    .filter(Boolean)
    .join(" · ");
}
