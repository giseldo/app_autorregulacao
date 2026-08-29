import "server-only";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { scoreConstructs, instrumentReliability, ALL_CONSTRUCTS } from "@/lib/mslq";
import { cronbachAlpha, median, welchTTest, type WelchTTestResult } from "@/lib/stats";
import type { Profile, MslqApplication, MslqQuestion, Course, MslqRound } from "@/lib/supabase/types";

export const ACTIVE_COURSE_COOKIE = "active_course_id";

export interface StudentOverview {
  /** null = aluno ainda não fez o primeiro login (do course_roster, ou só
   * identificado por e-mail/nome numa aplicação importada de planilha). */
  profile: Profile | null;
  name: string;
  email: string;
  applicationsCount: number;
  latest: { application: MslqApplication; scores: Record<string, number> } | null;
  /** Média de todos os construtos (Ansiedade invertida) — um único número de "risco". */
  overallScore: number | null;
  /** Última aplicação de cada rodada da pesquisa (pré-teste/pós-teste/3ª aplicação),
   * usada para mostrar a evolução do aluno ao longo do tempo, não só a foto atual. */
  byRound: Partial<Record<MslqRound, { application: MslqApplication; scores: Record<string, number>; overallScore: number }>>;
}

function overallOf(scores: Record<string, number>): number {
  const normalized = ALL_CONSTRUCTS.map((c) => {
    const v = scores[c.constructo];
    if (v == null) return null;
    return c.invertido ? 8 - v : v;
  }).filter((v): v is number => v !== null);
  return normalized.length ? normalized.reduce((a, b) => a + b, 0) / normalized.length : 0;
}

/** Turma "ativa" do professor: a escolhida no seletor de turma (cookie
 * active_course_id, ver switchActiveCourse em app/actions/professor.ts) se
 * ainda pertencer a ele, senão a mais recentemente sincronizada. */
export async function getActiveCourse(teacherId: string): Promise<Course | null> {
  const supabase = await createClient();
  const cookieStore = await cookies();
  const preferredId = cookieStore.get(ACTIVE_COURSE_COOKIE)?.value;

  if (preferredId) {
    const { data } = await supabase
      .from("courses")
      .select("*")
      .eq("id", preferredId)
      .eq("teacher_id", teacherId)
      .maybeSingle();
    if (data) return data;
  }

  const { data } = await supabase
    .from("courses")
    .select("*")
    .eq("teacher_id", teacherId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ?? null;
}

/** Todas as turmas sincronizadas por este professor, mais recente primeiro —
 * usado pelo seletor de turma na sidebar quando há mais de uma. */
export async function listCoursesForTeacher(teacherId: string): Promise<Course[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("courses")
    .select("*")
    .eq("teacher_id", teacherId)
    .order("created_at", { ascending: false });
  return data ?? [];
}

function scoresFor(
  application: MslqApplication,
  questions: MslqQuestion[],
  answers: { application_id: string; id_questao: string; valor: number }[]
): Record<string, number> {
  const answersMap: Record<string, number> = {};
  for (const a of answers) {
    if (a.application_id === application.id) answersMap[a.id_questao] = a.valor;
  }
  return scoreConstructs(questions, answersMap);
}

function summarize(
  apps: MslqApplication[],
  questions: MslqQuestion[],
  answers: { application_id: string; id_questao: string; valor: number }[],
  profile: Profile | null,
  name: string,
  email: string
): StudentOverview {
  const applicationsCount = apps.length;
  const last = apps[apps.length - 1] ?? null;

  const byRound: StudentOverview["byRound"] = {};
  for (const round of ["pre", "pos", "extra"] as MslqRound[]) {
    const matches = apps.filter((a) => a.round === round);
    const application = matches[matches.length - 1];
    if (!application) continue;
    const scores = scoresFor(application, questions, answers);
    byRound[round] = { application, scores, overallScore: overallOf(scores) };
  }

  if (!last) {
    return { profile, name, email, applicationsCount, latest: null, overallScore: null, byRound };
  }

  const scores = scoresFor(last, questions, answers);
  const overallScore = overallOf(scores);

  return { profile, name, email, applicationsCount, latest: { application: last, scores }, overallScore, byRound };
}

export interface RecommendationsSummary {
  total: number;
  personalizadas: number;
  controle: number;
  byConstruct: { constructo: string; count: number }[];
}

/** Personalizada = direcionada a um aluno específico (student_id preenchido);
 * controle = broadcast para a turma toda (manual ou recomendação automática), sem alvo. */
export async function getRecommendationsSummary(courseId: string): Promise<RecommendationsSummary> {
  const supabase = await createClient();
  const { data } = await supabase.from("recommendations").select("student_id, constructo").eq("course_id", courseId);
  const rows = data ?? [];

  const personalizadas = rows.filter((r) => r.student_id !== null).length;
  const counts = new Map<string, number>();
  for (const r of rows) {
    if (!r.constructo) continue;
    counts.set(r.constructo, (counts.get(r.constructo) ?? 0) + 1);
  }
  const byConstruct = ALL_CONSTRUCTS.map((c) => ({ constructo: c.constructo, count: counts.get(c.constructo) ?? 0 }));

  return { total: rows.length, personalizadas, controle: rows.length - personalizadas, byConstruct };
}

const EVALUATION_ITEMS = [
  { key: "clareza", label: "Clareza" },
  { key: "satisfacao", label: "Satisfação geral" },
  { key: "recomendaria", label: "Recomendaria a outros" },
  { key: "resolveu_problema", label: "Resolver o problema" },
] as const;

export interface RecommendationEvaluationSummary {
  count: number;
  overallAvg: number | null;
  medianOverall: number | null;
  /** % de respostas individuais (não de avaliações) na faixa 5-7. */
  favorablePct: number | null;
  /** alfa de Cronbach entre os 4 itens; null se não houver avaliações suficientes (n < 2) ou variância total zero. */
  cronbachAlpha: number | null;
  items: { key: string; label: string; avg: number }[];
}

/** Agrega as avaliações reais que os alunos deram às recomendações desta turma
 * (tabela recommendation_evaluations, ver migration 0010) — nenhum número aqui é inventado:
 * se não houver avaliações ainda, os campos vêm null/0. */
export async function getRecommendationEvaluationSummary(courseId: string): Promise<RecommendationEvaluationSummary> {
  const supabase = await createClient();
  const empty: RecommendationEvaluationSummary = {
    count: 0,
    overallAvg: null,
    medianOverall: null,
    favorablePct: null,
    cronbachAlpha: null,
    items: [],
  };

  const { data: recs } = await supabase.from("recommendations").select("id").eq("course_id", courseId);
  const recIds = (recs ?? []).map((r) => r.id);
  if (recIds.length === 0) return empty;

  const { data: evals } = await supabase
    .from("recommendation_evaluations")
    .select("clareza, satisfacao, recomendaria, resolveu_problema")
    .in("recommendation_id", recIds);
  const rows = evals ?? [];
  if (rows.length === 0) return empty;

  const matrix = rows.map((r) => EVALUATION_ITEMS.map((d) => r[d.key]));
  const items = EVALUATION_ITEMS.map((d, j) => ({
    key: d.key,
    label: d.label,
    avg: matrix.reduce((acc, row) => acc + row[j], 0) / matrix.length,
  }));

  const overallPerRow = matrix.map((row) => row.reduce((a, b) => a + b, 0) / row.length);
  const overallAvg = overallPerRow.reduce((a, b) => a + b, 0) / overallPerRow.length;

  const allAnswers = matrix.flat();
  const favorablePct = allAnswers.filter((v) => v >= 5).length / allAnswers.length;

  return {
    count: rows.length,
    overallAvg,
    medianOverall: median(overallPerRow),
    favorablePct,
    cronbachAlpha: cronbachAlpha(matrix),
    items,
  };
}

export interface RecommendationEvaluationRow {
  studentName: string;
  studentEmail: string;
  constructo: string | null;
  title: string;
  clareza: number;
  satisfacao: number;
  recomendaria: number;
  resolveu_problema: number;
  created_at: string;
}

/** Uma linha por avaliação individual (não agregada) — usado no export
 * XLSX, onde cada observação real importa mais que a média. */
export async function getRecommendationEvaluationsRaw(courseId: string): Promise<RecommendationEvaluationRow[]> {
  const supabase = await createClient();

  const { data: recs } = await supabase.from("recommendations").select("id, constructo, title").eq("course_id", courseId);
  const recMap = new Map((recs ?? []).map((r) => [r.id, r]));
  const recIds = [...recMap.keys()];
  if (recIds.length === 0) return [];

  const { data: evals } = await supabase
    .from("recommendation_evaluations")
    .select("recommendation_id, student_id, clareza, satisfacao, recomendaria, resolveu_problema, created_at")
    .in("recommendation_id", recIds);
  const rows = evals ?? [];
  if (rows.length === 0) return [];

  const studentIds = [...new Set(rows.map((r) => r.student_id))];
  const { data: profiles } = await supabase.from("profiles").select("id, name, email").in("id", studentIds);
  const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));

  return rows.map((r) => {
    const rec = recMap.get(r.recommendation_id);
    const profile = profileMap.get(r.student_id);
    return {
      studentName: profile?.name ?? "—",
      studentEmail: profile?.email ?? "—",
      constructo: rec?.constructo ?? null,
      title: rec?.title ?? "—",
      clareza: r.clareza,
      satisfacao: r.satisfacao,
      recomendaria: r.recomendaria,
      resolveu_problema: r.resolveu_problema,
      created_at: r.created_at,
    };
  });
}

export async function getCourseOverview(courseId: string): Promise<{
  students: StudentOverview[];
  questions: MslqQuestion[];
  /** Consistência interna do instrumento nesta turma, calculada a partir das
   * mesmas respostas já carregadas aqui (não custa nenhuma query a mais). */
  reliability: ReturnType<typeof instrumentReliability>;
}> {
  const supabase = await createClient();

  const [{ data: enrollments }, { data: questions }, { data: roster }] = await Promise.all([
    supabase.from("enrollments").select("student_id, profiles(*)").eq("course_id", courseId),
    supabase.from("mslq_questions").select("*"),
    supabase.from("course_roster").select("*").eq("course_id", courseId),
  ]);

  const students = (enrollments ?? [])
    .map((e) => (e as unknown as { profiles: Profile | null }).profiles)
    .filter((p): p is Profile => p !== null);

  const enrolledEmails = new Set(students.map((s) => s.email));
  const studentIds = students.map((s) => s.id);

  // Aplicações de alunos já logados (mesmo se o course_id delas ficou nulo por
  // terem sido respondidas antes da matrícula existir) + aplicações importadas
  // por e-mail (sem student_id ainda) para esta turma — é isso que faz o
  // professor enxergar dados de quem nunca fez login no app.
  const [{ data: appsByStudent }, { data: appsByRoster }] = await Promise.all([
    studentIds.length
      ? supabase
          .from("mslq_applications")
          .select("*")
          .in("student_id", studentIds)
          .order("applied_at", { ascending: true })
      : Promise.resolve({ data: [] as MslqApplication[] }),
    supabase
      .from("mslq_applications")
      .select("*")
      .eq("course_id", courseId)
      .is("student_id", null)
      .order("applied_at", { ascending: true }),
  ]);

  const applications = [...(appsByStudent ?? []), ...(appsByRoster ?? [])];
  const appIds = applications.map((a) => a.id);
  const { data: answers } = appIds.length
    ? await supabase.from("mslq_answers").select("*").in("application_id", appIds)
    : { data: [] };

  const overview: StudentOverview[] = students.map((profile) => {
    const studentApps = applications.filter((a) => a.student_id === profile.id);
    return summarize(studentApps, questions ?? [], answers ?? [], profile, profile.name, profile.email);
  });

  // Alunos que o professor já sincronizou do Classroom mas que ainda não
  // fizeram o primeiro login no app (sem profiles/enrollments ainda) — se
  // houver aplicações importadas por e-mail pra eles, aparecem aqui com dados.
  const pending: StudentOverview[] = (roster ?? [])
    .filter((r) => !enrolledEmails.has(r.email))
    .map((r) => {
      const rosterApps = applications.filter((a) => a.student_id === null && a.roster_email === r.email);
      return summarize(rosterApps, questions ?? [], answers ?? [], null, r.name, r.email);
    });

  // Respondentes importados cujo e-mail não está nem em profiles nem no
  // roster do Classroom (ex: e-mail pessoal usado no Google Forms) — sem
  // isso ficariam invisíveis pro professor mesmo tendo dado real importado.
  const knownEmails = new Set([...enrolledEmails, ...(roster ?? []).map((r) => r.email)]);
  const extraEmails = new Map<string, string>();
  for (const a of appsByRoster ?? []) {
    if (a.roster_email && !knownEmails.has(a.roster_email) && !extraEmails.has(a.roster_email)) {
      extraEmails.set(a.roster_email, a.roster_name ?? a.roster_email);
    }
  }
  const unmatched: StudentOverview[] = [...extraEmails.entries()].map(([email, name]) => {
    const rosterApps = applications.filter((a) => a.student_id === null && a.roster_email === email);
    return summarize(rosterApps, questions ?? [], answers ?? [], null, name, email);
  });

  const all = [...overview, ...pending, ...unmatched].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  // Uma linha por aplicação (id_questao → valor) para o alfa de Cronbach:
  // todas as aplicações da turma entram, de qualquer rodada, porque o que se
  // mede aqui é a confiabilidade do instrumento, não a evolução do aluno.
  const responsesByApplication = new Map<string, Record<string, number>>();
  for (const a of answers ?? []) {
    const row = responsesByApplication.get(a.application_id) ?? {};
    row[a.id_questao] = a.valor;
    responsesByApplication.set(a.application_id, row);
  }

  return {
    students: all,
    questions: questions ?? [],
    reliability: instrumentReliability(questions ?? [], [...responsesByApplication.values()]),
  };
}

export interface ConstructTimelinePoint {
  /** ISO da primeira aplicação daquele dia (só para ordenar). */
  date: string;
  /** Rótulo curto dd/mm para o eixo do gráfico. */
  label: string;
  /** Quantas aplicações entraram na média daquele ponto. */
  n: number;
  /** Média da turma por construto naquele dia; null quando ninguém respondeu
   * todos os itens do construto. */
  averages: Record<string, number | null>;
}

/** Evolução longitudinal da TURMA: média por construto agrupada por dia de
 * aplicação, em ordem cronológica. É o complemento classe-inteira da evolução
 * individual que já existe na tela do aluno (/professor/alunos/[id]).
 *
 * Usa a mesma regra de inclusão do getCourseOverview: aplicações de alunos
 * matriculados (mesmo com course_id nulo) somadas às importadas por e-mail
 * desta turma.
 */
export async function getConstructTimeline(courseId: string): Promise<ConstructTimelinePoint[]> {
  const supabase = await createClient();

  const [{ data: enrollments }, { data: questions }] = await Promise.all([
    supabase.from("enrollments").select("student_id").eq("course_id", courseId),
    supabase.from("mslq_questions").select("*"),
  ]);
  const studentIds = (enrollments ?? []).map((e) => e.student_id);

  const [{ data: appsByStudent }, { data: appsByRoster }] = await Promise.all([
    studentIds.length
      ? supabase
          .from("mslq_applications")
          .select("id, applied_at")
          .in("student_id", studentIds)
          .order("applied_at", { ascending: true })
      : Promise.resolve({ data: [] as { id: string; applied_at: string }[] }),
    supabase
      .from("mslq_applications")
      .select("id, applied_at")
      .eq("course_id", courseId)
      .is("student_id", null)
      .order("applied_at", { ascending: true }),
  ]);

  const applications = [...(appsByStudent ?? []), ...(appsByRoster ?? [])];
  if (applications.length === 0) return [];

  const appIds = applications.map((a) => a.id);
  const { data: answers } = await supabase.from("mslq_answers").select("*").in("application_id", appIds);

  // Agrupa as respostas por aplicação e as aplicações por dia — duas pessoas
  // que responderam no mesmo dia viram um único ponto (média da turma naquele dia).
  const answersByApp = new Map<string, Record<string, number>>();
  for (const a of answers ?? []) {
    const row = answersByApp.get(a.application_id) ?? {};
    row[a.id_questao] = a.valor;
    answersByApp.set(a.application_id, row);
  }

  const byDay = new Map<string, { date: string; scoreMaps: Record<string, number>[] }>();
  for (const app of applications) {
    const scores = scoreConstructs(questions ?? [], answersByApp.get(app.id) ?? {});
    if (Object.keys(scores).length === 0) continue;
    const day = app.applied_at.slice(0, 10);
    const bucket = byDay.get(day) ?? { date: app.applied_at, scoreMaps: [] };
    bucket.scoreMaps.push(scores);
    byDay.set(day, bucket);
  }

  return [...byDay.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(({ date, scoreMaps }) => ({
      date,
      label: new Date(`${date.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
      }),
      n: scoreMaps.length,
      averages: Object.fromEntries(
        Object.keys(scoreMaps[0]).map((constructo) => {
          const vals = scoreMaps.map((m) => m[constructo]).filter((v): v is number => v != null);
          return [constructo, vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : null];
        })
      ),
    }));
}

export interface ProfessorAlert {
  /** "queda" = escore geral caiu entre as duas aplicações mais recentes;
   * "metas" = histórico repetido de metas abandonadas. */
  type: "queda" | "metas";
  severity: "alta" | "media";
  studentId: string;
  name: string;
  email: string;
  detail: string;
}

/** Queda considerada relevante no escore geral (escala 1–7) entre as duas
 * últimas aplicações do mesmo aluno. */
const QUEDA_THRESHOLD = 0.5;

/** Metas abandonadas consecutivas que disparam o alerta de desengajamento. */
const METAS_ABANDONADAS_MIN = 2;

/** Sinais proativos de atenção: o professor não deveria precisar abrir aluno
 * por aluno para descobrir quem piorou ou quem desistiu das metas.
 *
 * - queda: compara o escore geral das duas aplicações mais recentes de cada
 *   matriculado (mesmo incluído no timeline acima);
 * - metas: conta metas encerradas como "abandonada".
 */
export async function getProfessorAlerts(courseId: string, limite: number): Promise<ProfessorAlert[]> {
  const supabase = await createClient();

  const [{ data: enrollments }, { data: goals }] = await Promise.all([
    supabase.from("enrollments").select("student_id, profiles(id, name, email)").eq("course_id", courseId),
    supabase
      .from("study_goals")
      .select("student_id, status")
      .eq("status", "abandonada"),
  ]);

  const matriculados = (enrollments ?? [])
    .map((e) => (e as unknown as { profiles: { id: string; name: string; email: string } | null }).profiles)
    .filter((p): p is { id: string; name: string; email: string } => p !== null);
  const byId = new Map(matriculados.map((p) => [p.id, p]));
  const studentIds = matriculados.map((p) => p.id);
  const alerts: ProfessorAlert[] = [];
  if (studentIds.length === 0) return alerts;

  // --- queda entre as duas aplicações mais recentes ---
  const [{ data: apps }, { data: questions }] = await Promise.all([
    supabase
      .from("mslq_applications")
      .select("id, student_id, applied_at")
      .in("student_id", studentIds)
      .order("applied_at", { ascending: true }),
    supabase.from("mslq_questions").select("*"),
  ]);

  const appIds = (apps ?? []).map((a) => a.id);
  const { data: answers } = appIds.length
    ? await supabase.from("mslq_answers").select("*").in("application_id", appIds)
    : { data: [] };

  const answersByApp = new Map<string, Record<string, number>>();
  for (const a of answers ?? []) {
    const row = answersByApp.get(a.application_id) ?? {};
    row[a.id_questao] = a.valor;
    answersByApp.set(a.application_id, row);
  }

  function escoreGeral(appId: string): number | null {
    const scores = scoreConstructs(questions ?? [], answersByApp.get(appId) ?? {});
    const vals = Object.values(scores);
    if (vals.length === 0) return null;
    return vals.reduce((x, y) => x + y, 0) / vals.length;
  }

  const lastTwoByStudent = new Map<string, { prev: number | null; last: number | null; at: string }>();
  for (const app of apps ?? []) {
    // Aplicações importadas por e-mail (student_id null) não têm perfil para
    // linkar o alerta — saem da análise de queda.
    if (app.student_id == null || !byId.has(app.student_id)) continue;
    lastTwoByStudent.set(app.student_id, {
      prev: lastTwoByStudent.get(app.student_id)?.last ?? null,
      last: escoreGeral(app.id),
      at: app.applied_at,
    });
  }

  for (const [studentId, { prev, last, at }] of lastTwoByStudent) {
    const profile = byId.get(studentId);
    if (!profile || prev == null || last == null) continue;
    const diff = last - prev;
    if (diff < -QUEDA_THRESHOLD) {
      alerts.push({
        type: "queda",
        severity: last < limite ? "alta" : "media",
        studentId,
        name: profile.name,
        email: profile.email,
        detail: `Escore geral caiu ${Math.abs(diff).toFixed(1)} ponto(s) na aplicação de ${fmtDateBR(at)} (${prev.toFixed(1)} → ${last.toFixed(1)}).`,
      });
    }
  }

  // --- metas abandonadas repetidas ---
  const abandonadasPorAluno = new Map<string, number>();
  for (const g of goals ?? []) {
    if (!byId.has(g.student_id)) continue;
    abandonadasPorAluno.set(g.student_id, (abandonadasPorAluno.get(g.student_id) ?? 0) + 1);
  }
  for (const [studentId, count] of abandonadasPorAluno) {
    if (count < METAS_ABANDONADAS_MIN) continue;
    const profile = byId.get(studentId)!;
    alerts.push({
      type: "metas",
      severity: "media",
      studentId,
      name: profile.name,
      email: profile.email,
      detail: `${count} metas já foram encerradas como abandonadas — vale uma conversa sobre metas menores e mais realistas.`,
    });
  }

  return alerts.sort((a, b) => (a.severity === b.severity ? a.name.localeCompare(b.name, "pt-BR") : a.severity === "alta" ? -1 : 1));
}

function fmtDateBR(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR");
}

export interface ConstructEvaluation {
  /** Construto alvo das recomendações avaliadas. Cada modelo de recomendação
   * (recommendation_templates) cobre um conjunto de construtos, e a linha em
   * recommendations só guarda o construto — então é por ele que se agrupa. */
  constructo: string;
  /** Número de avaliações individuais recebidas. */
  avaliacoes: number;
  /** Média dos 4 itens (clareza, satisfação, recomendaria, resolveu) por
   * avaliação, depois média entre avaliações — escala 1–7. */
  notaMedia: number | null;
  /** % de respostas favoráveis (5–7) entre todos os itens avaliados. */
  favoravelPct: number | null;
}

/** Qual tipo de recomendação funciona melhor? Agrupa as avaliações da turma
 * pelo construto alvo da recomendação — o substituto disponível para "por template",
 * já que a linha de recomendação não registra qual modelo originou o texto.
 * Com poucas avaliações por grupo, leia como indicativo descritivo. */
export async function getEvaluationByConstruct(courseId: string): Promise<ConstructEvaluation[]> {
  const supabase = await createClient();

  const { data: recs } = await supabase.from("recommendations").select("id, constructo").eq("course_id", courseId);
  const recIds = (recs ?? []).map((r) => r.id);
  if (recIds.length === 0) return [];

  const { data: evals } = await supabase
    .from("recommendation_evaluations")
    .select("recommendation_id, clareza, satisfacao, recomendaria, resolveu_problema")
    .in("recommendation_id", recIds);
  if (!evals || evals.length === 0) return [];

  const constructoPorRec = new Map((recs ?? []).map((r) => [r.id, r.constructo ?? "(sem construto)"]));
  const grupos = new Map<string, { notas: number[]; valores: number[] }>();
  for (const e of evals) {
    const chave = constructoPorRec.get(e.recommendation_id) ?? "(sem construto)";
    const grupo = grupos.get(chave) ?? { notas: [], valores: [] };
    const itens = [e.clareza, e.satisfacao, e.recomendaria, e.resolveu_problema];
    grupo.valores.push(...itens);
    grupo.notas.push(itens.reduce((a, b) => a + b, 0) / itens.length);
    grupos.set(chave, grupo);
  }

  return [...grupos.entries()]
    .map(([constructo, g]) => ({
      constructo,
      avaliacoes: g.notas.length,
      notaMedia: g.notas.reduce((a, b) => a + b, 0) / g.notas.length,
      favoravelPct: g.valores.filter((v) => v >= 5).length / g.valores.length,
    }))
    .sort((a, b) => b.avaliacoes - a.avaliacoes || a.constructo.localeCompare(b.constructo, "pt-BR"));
}

export interface LongFormatRow {
  participante: string;
  rodada: string;
  aplicacao: string;
  data: string;
  item: string;
  constructo: string;
  valor: number;
  /** Valor já com a inversão de item reverso aplicada — é este que entra no escore. */
  valor_corrigido: number;
}

/**
 * Respostas item a item em formato longo (uma linha por resposta), com o
 * respondente identificado só por um código — o formato que R, jamovi e SPSS
 * esperam e que pode circular fora do app sem levar nome nem e-mail junto.
 *
 * `codigos` mapeia e-mail → código e vem de quem chama, para o mesmo aluno ter
 * o mesmo código no XLSX identificado e neste CSV anônimo.
 *
 * A regra de quais aplicações pertencem à turma é a mesma de
 * getCourseOverview: as dos alunos matriculados (em qualquer turma, porque uma
 * aplicação pode ter sido respondida antes da matrícula existir) mais as
 * importadas por e-mail para esta turma.
 */
export async function getLongFormatResponses(
  courseId: string,
  codigos: Map<string, string>
): Promise<LongFormatRow[]> {
  const supabase = await createClient();

  const [{ data: enrollments }, { data: questions }] = await Promise.all([
    supabase.from("enrollments").select("student_id, profiles(id, email)").eq("course_id", courseId),
    supabase.from("mslq_questions").select("*"),
  ]);

  const perfis = (enrollments ?? [])
    .map((e) => (e as unknown as { profiles: { id: string; email: string } | null }).profiles)
    .filter((p): p is { id: string; email: string } => p !== null);
  const emailPorStudentId = new Map(perfis.map((p) => [p.id, p.email]));

  const [{ data: porAluno }, { data: porEmail }] = await Promise.all([
    perfis.length
      ? supabase
          .from("mslq_applications")
          .select("*")
          .in(
            "student_id",
            perfis.map((p) => p.id)
          )
          .order("applied_at", { ascending: true })
      : Promise.resolve({ data: [] as MslqApplication[] }),
    supabase
      .from("mslq_applications")
      .select("*")
      .eq("course_id", courseId)
      .is("student_id", null)
      .order("applied_at", { ascending: true }),
  ]);

  const applications = [...(porAluno ?? []), ...(porEmail ?? [])];
  if (applications.length === 0) return [];

  const { data: answers } = await supabase
    .from("mslq_answers")
    .select("*")
    .in(
      "application_id",
      applications.map((a) => a.id)
    );

  const questionById = new Map((questions ?? []).map((q) => [q.id_questao, q]));

  // Numeração por participante (1ª, 2ª, 3ª aplicação dele) — as aplicações já
  // vêm em ordem cronológica.
  const contador = new Map<string, number>();
  const ordem = new Map<string, string>();
  for (const a of applications) {
    const email = a.student_id ? emailPorStudentId.get(a.student_id) : a.roster_email;
    if (!email) continue;
    const n = (contador.get(email) ?? 0) + 1;
    contador.set(email, n);
    ordem.set(a.id, String(n));
  }

  const rows: LongFormatRow[] = [];
  for (const a of answers ?? []) {
    const application = applications.find((app) => app.id === a.application_id);
    if (!application) continue;
    const email = application.student_id
      ? emailPorStudentId.get(application.student_id)
      : application.roster_email;
    if (!email) continue;

    const q = questionById.get(a.id_questao);
    if (!q) continue;

    rows.push({
      participante: codigos.get(email) ?? "P000",
      rodada: application.round ?? "sem_rodada",
      aplicacao: ordem.get(application.id) ?? "1",
      data: application.applied_at,
      item: a.id_questao,
      constructo: q.constructo,
      valor: a.valor,
      valor_corrigido: q.reversa ? 8 - a.valor : a.valor,
    });
  }

  return rows.sort(
    (x, y) =>
      x.participante.localeCompare(y.participante) ||
      x.aplicacao.localeCompare(y.aplicacao) ||
      x.item.localeCompare(y.item, "pt-BR", { numeric: true })
  );
}


export interface AutoVsManualGroup {
  enviadas: number;
  lidas: number;
  avaliadas: number;
  /** Média dos 4 itens de avaliação, entre as avaliações deste grupo. */
  notaMedia: number | null;
}

export interface AutoVsManualComparison {
  auto: AutoVsManualGroup;
  manual: AutoVsManualGroup;
  /** Comparação das notas médias por avaliação (grupos independentes). */
  teste: WelchTTestResult | null;
}

/**
 * Recomendação automática × recomendação escrita pelo professor: quantas foram
 * enviadas, quantas foram lidas, quantas foram avaliadas e com que nota — a
 * pergunta de pesquisa que o campo recommendations.auto já permitia responder,
 * mas que nenhuma tela mostrava.
 *
 * A comparação das notas é um t de Welch (grupos independentes, tamanhos e
 * variâncias diferentes), não pareado: são recomendações distintas.
 */
export async function getAutoVsManualComparison(courseId: string): Promise<AutoVsManualComparison> {
  const supabase = await createClient();
  const vazio: AutoVsManualGroup = { enviadas: 0, lidas: 0, avaliadas: 0, notaMedia: null };

  const { data: recs } = await supabase.from("recommendations").select("id, auto").eq("course_id", courseId);
  const rows = recs ?? [];
  if (rows.length === 0) return { auto: vazio, manual: vazio, teste: null };

  const recIds = rows.map((r) => r.id);
  const autoIds = new Set(rows.filter((r) => r.auto).map((r) => r.id));

  const [{ data: reads }, { data: evals }] = await Promise.all([
    supabase.from("recommendation_reads").select("recommendation_id").in("recommendation_id", recIds),
    supabase
      .from("recommendation_evaluations")
      .select("recommendation_id, clareza, satisfacao, recomendaria, resolveu_problema")
      .in("recommendation_id", recIds),
  ]);

  const notas = { auto: [] as number[], manual: [] as number[] };
  for (const e of evals ?? []) {
    const media = (e.clareza + e.satisfacao + e.recomendaria + e.resolveu_problema) / 4;
    (autoIds.has(e.recommendation_id) ? notas.auto : notas.manual).push(media);
  }

  const grupo = (isAuto: boolean): AutoVsManualGroup => {
    const lista = isAuto ? notas.auto : notas.manual;
    return {
      enviadas: rows.filter((r) => (r.auto ? isAuto : !isAuto)).length,
      lidas: (reads ?? []).filter((r) => autoIds.has(r.recommendation_id) === isAuto).length,
      avaliadas: lista.length,
      notaMedia: lista.length ? lista.reduce((a, b) => a + b, 0) / lista.length : null,
    };
  };

  return { auto: grupo(true), manual: grupo(false), teste: welchTTest(notas.auto, notas.manual) };
}
