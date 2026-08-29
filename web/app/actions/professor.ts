"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getActiveCourse, ACTIVE_COURSE_COOKIE } from "@/lib/professorData";
import { runAutoTipForCourse } from "@/lib/autoTip";
import { getOpenRoundForCourse, getRoundsOverview } from "@/lib/rounds";
import { formatRecommendationText } from "@/lib/recommendationText";
import {
  getTeacherAccessToken,
  listCourses,
  listStudents,
  createCourseWorkMaterial,
  gradeStudentSubmission,
  listAllStudentSubmissions,
  listCourseWork,
  returnStudentSubmission,
  setCourseWorkMaxPoints,
} from "@/lib/google/classroom";

export type ActionState = { error?: string; success?: string } | undefined;

const CORRECAO_CONCORRENCIA = 5;

async function executarEmLotes<T>(itens: T[], fn: (item: T) => Promise<void>): Promise<void> {
  for (let i = 0; i < itens.length; i += CORRECAO_CONCORRENCIA) {
    await Promise.all(itens.slice(i, i + CORRECAO_CONCORRENCIA).map(fn));
  }
}

function foiEntregue(state?: string): boolean {
  return state === "TURNED_IN" || state === "RETURNED" || state === "STUDENT_EDITED_AFTER_TURN_IN";
}

/** Corrige toda a turma com a regra binária solicitada: 100 para uma entrega
 * que chegou ao professor e 0 para as demais; em seguida devolve cada envio. */
export async function gradeAllClassroomSubmissions(
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  void _prev;
  void _formData;
  const { profile } = await requireProfile("professor");
  const course = await getActiveCourse(profile.id);
  if (!course) return { error: "Sincronize e selecione uma turma antes de corrigir as atividades." };

  try {
    const token = await getTeacherAccessToken(profile.id);
    const [courseWork, submissions] = await Promise.all([
      listCourseWork(token, course.google_course_id),
      listAllStudentSubmissions(token, course.google_course_id),
    ]);

    const atividades = courseWork.filter((item) => item.state === "PUBLISHED");
    const idsAtividades = new Set(atividades.map((item) => item.id));
    const entregas = submissions.filter((item) => idsAtividades.has(item.courseWorkId));

    if (atividades.length === 0 || entregas.length === 0) {
      return { error: "Não há atividades publicadas com envios de alunos para corrigir nesta turma." };
    }

    const atividadesComErro = new Set<string>();
    await executarEmLotes(atividades, async (atividade) => {
      try {
        await setCourseWorkMaxPoints(token, course.google_course_id, atividade.id);
      } catch {
        atividadesComErro.add(atividade.id);
      }
    });

    let notas100 = 0;
    let notas0 = 0;
    let devolvidas = 0;
    let falhas = 0;

    await executarEmLotes(entregas, async (submission) => {
      if (atividadesComErro.has(submission.courseWorkId)) {
        falhas += 1;
        return;
      }

      const entregue = foiEntregue(submission.state);
      const nota = entregue ? 100 : 0;
      try {
        await gradeStudentSubmission(
          token,
          course.google_course_id,
          submission.courseWorkId,
          submission.id,
          nota
        );
        if (nota === 100) notas100 += 1;
        else notas0 += 1;

        if (submission.state !== "RETURNED") {
          await returnStudentSubmission(
            token,
            course.google_course_id,
            submission.courseWorkId,
            submission.id
          );
        }
        devolvidas += 1;
      } catch {
        falhas += 1;
      }
    });

    revalidatePath("/professor/dashboard-interacao");
    const resumo = `${notas100} nota(s) 100, ${notas0} nota(s) 0 e ${devolvidas} atividade(s) devolvida(s).`;
    if (falhas > 0 || atividadesComErro.size > 0) {
      return {
        error:
          `Correção parcialmente concluída: ${resumo} ` +
          `${falhas} envio(s) falharam; ${atividadesComErro.size} atividade(s) não puderam ser configuradas com valor 100.`,
      };
    }
    return { success: `Correção em lote concluída: ${resumo}` };
  } catch (e) {
    return {
      error:
        "Não foi possível corrigir as atividades no Google Classroom: " +
        (e instanceof Error ? e.message : "erro desconhecido") +
        ". Se esta permissão ainda não foi autorizada, saia e entre novamente como professor.",
    };
  }
}

/** Atribui zero somente aos envios que ainda não foram entregues, preservando
 * integralmente as notas e os estados dos trabalhos já entregues. */
export async function gradeMissingClassroomSubmissionsZero(
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  void _prev;
  void _formData;
  const { profile } = await requireProfile("professor");
  const course = await getActiveCourse(profile.id);
  if (!course) return { error: "Sincronize e selecione uma turma antes de atribuir as notas." };

  try {
    const token = await getTeacherAccessToken(profile.id);
    const [courseWork, submissions] = await Promise.all([
      listCourseWork(token, course.google_course_id),
      listAllStudentSubmissions(token, course.google_course_id),
    ]);
    const atividades = courseWork.filter((item) => item.state === "PUBLISHED");
    const idsAtividades = new Set(atividades.map((item) => item.id));
    const naoEntregues = submissions.filter(
      (item) => idsAtividades.has(item.courseWorkId) && !foiEntregue(item.state)
    );

    if (naoEntregues.length === 0) {
      return { success: "Nenhuma atividade não entregue foi encontrada. Nenhuma nota foi alterada." };
    }

    const idsComPendencias = new Set(naoEntregues.map((item) => item.courseWorkId));
    const atividadesComErro = new Set<string>();
    await executarEmLotes(
      atividades.filter((item) => idsComPendencias.has(item.id)),
      async (atividade) => {
        try {
          await setCourseWorkMaxPoints(token, course.google_course_id, atividade.id);
        } catch {
          atividadesComErro.add(atividade.id);
        }
      }
    );

    let notas0 = 0;
    let falhas = 0;
    await executarEmLotes(naoEntregues, async (submission) => {
      if (atividadesComErro.has(submission.courseWorkId)) {
        falhas += 1;
        return;
      }
      try {
        await gradeStudentSubmission(
          token,
          course.google_course_id,
          submission.courseWorkId,
          submission.id,
          0
        );
        notas0 += 1;
      } catch {
        falhas += 1;
      }
    });

    revalidatePath("/professor/dashboard-interacao");
    if (falhas > 0) {
      return {
        error: `Operação parcialmente concluída: ${notas0} nota(s) 0 atribuída(s) e ${falhas} falha(s).`,
      };
    }
    return { success: `${notas0} atividade(s) não entregue(s) receberam nota 0.` };
  } catch (e) {
    return {
      error:
        "Não foi possível atribuir nota 0 no Google Classroom: " +
        (e instanceof Error ? e.message : "erro desconhecido") +
        ". Se esta permissão ainda não foi autorizada, saia e entre novamente como professor.",
    };
  }
}

/** Troca a turma "ativa" exibida em todo o painel do professor (dashboard,
 * alunos, envio de recomendação, etc — todos leem getActiveCourse). Guardado num
 * cookie porque o professor pode ter mais de uma turma sincronizada. */
export async function switchActiveCourse(formData: FormData): Promise<void> {
  const { profile } = await requireProfile("professor");
  const courseId = (formData.get("course_id") as string) || "";

  const supabase = await createClient();
  const { data: course } = await supabase
    .from("courses")
    .select("id")
    .eq("id", courseId)
    .eq("teacher_id", profile.id)
    .maybeSingle();

  if (!course) return;

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_COURSE_COOKIE, courseId, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });

  revalidatePath("/professor", "layout");
}

export async function fetchGoogleCourses(): Promise<
  { courses?: { id: string; name: string }[]; error?: string }
> {
  const { profile } = await requireProfile("professor");
  try {
    const token = await getTeacherAccessToken(profile.id);
    const courses = await listCourses(token);
    return { courses };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erro ao listar turmas do Classroom." };
  }
}

export async function syncCourse(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile } = await requireProfile("professor");
  const googleCourseId = (formData.get("google_course_id") as string) || "";
  const name = (formData.get("name") as string) || "";

  if (!googleCourseId || !name) {
    return { error: "Selecione uma turma do Classroom." };
  }

  try {
    const token = await getTeacherAccessToken(profile.id);
    const students = await listStudents(token, googleCourseId);

    const admin = createAdminClient();

    const { data: course, error: courseError } = await admin
      .from("courses")
      .upsert(
        { google_course_id: googleCourseId, name, teacher_id: profile.id },
        { onConflict: "google_course_id" }
      )
      .select("id")
      .single();

    if (courseError || !course) {
      return { error: courseError?.message ?? "Falha ao salvar a turma." };
    }

    if (students.length > 0) {
      await admin.from("course_roster").upsert(
        students.map((s) => ({
          course_id: course.id,
          email: s.profile.emailAddress,
          name: s.profile.name.fullName,
          google_user_id: s.userId,
        })),
        { onConflict: "course_id,email" }
      );

      // reconcilia na hora com alunos que já tenham logado antes da sincronização
      const { data: existingProfiles } = await admin
        .from("profiles")
        .select("id, email")
        .in(
          "email",
          students.map((s) => s.profile.emailAddress)
        );

      if (existingProfiles && existingProfiles.length > 0) {
        await admin.from("enrollments").upsert(
          existingProfiles.map((p) => ({ course_id: course.id, student_id: p.id })),
          { onConflict: "course_id,student_id", ignoreDuplicates: true }
        );
      }
    }
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Falha ao sincronizar a turma." };
  }

  redirect("/professor/dashboard");
}

export async function sendRecommendation(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile } = await requireProfile("professor");
  const supabase = await createClient();

  const courseId = (formData.get("course_id") as string) || "";
  const rawTarget = (formData.get("student_id") as string) || ""; // "" = turma toda
  const constructo = (formData.get("constructo") as string) || null;
  const title = ((formData.get("title") as string) || "").trim();
  const content = formatRecommendationText(((formData.get("content") as string) || "").trim());

  if (!courseId || !title || !content) {
    return { error: "Preencha destinatário, título e conteúdo." };
  }

  const { data: course } = await supabase
    .from("courses")
    .select("google_course_id")
    .eq("id", courseId)
    .single();

  if (!course) return { error: "Turma não encontrada." };

  // Alvo individual pode ser um aluno já logado (id do profile) ou um aluno
  // do roster do Classroom que ainda não logou no app (prefixo "email:") —
  // nesse segundo caso não existe profiles.id ainda, então guardamos só o
  // e-mail em roster_email e publicamos no Classroom por e-mail mesmo assim.
  let studentId: string | null = null;
  let rosterEmail: string | null = null;
  let studentEmail: string | null = null;

  if (rawTarget.startsWith("email:")) {
    const email = rawTarget.slice("email:".length);
    const { data: rosterRow } = await supabase
      .from("course_roster")
      .select("email")
      .eq("course_id", courseId)
      .eq("email", email)
      .maybeSingle();
    if (!rosterRow) return { error: "Aluno não encontrado na turma." };
    rosterEmail = email;
    studentEmail = email;
  } else if (rawTarget) {
    const { data: student } = await supabase.from("profiles").select("email").eq("id", rawTarget).single();
    if (!student) return { error: "Aluno não encontrado." };
    studentId = rawTarget;
    studentEmail = student.email;
  }

  const { data: rec, error: insertError } = await supabase
    .from("recommendations")
    .insert({
      teacher_id: profile.id,
      student_id: studentId,
      roster_email: rosterEmail,
      course_id: courseId,
      constructo,
      title,
      content,
      auto: false,
    })
    .select("id")
    .single();

  if (insertError || !rec) {
    return { error: insertError?.message ?? "Falha ao salvar a recomendação." };
  }

  try {
    const token = await getTeacherAccessToken(profile.id);
    const material = await createCourseWorkMaterial(token, course.google_course_id, {
      title,
      description: content,
      studentEmails: studentEmail ? [studentEmail] : undefined,
    });
    await supabase
      .from("recommendations")
      .update({ classroom_courseworkmaterial_id: material.id })
      .eq("id", rec.id);
  } catch (e) {
    // a recomendação já está salva no app; só a publicação no Classroom falhou
    return {
      success:
        "Recomendação salva no app, mas não foi possível publicar no Google Classroom: " +
        (e instanceof Error ? e.message : "erro desconhecido"),
    };
  }

  return { success: "Recomendação enviada e publicada no Google Classroom!" };
}

// Conteúdo fixo só para validar o mecanismo de "recomendação automática" do chatbot
// (recommendations.auto = true) antes de existir um agendamento de verdade —
// ver lib/groq.ts / components/Chatbot.tsx.
const AUTO_TIP_TITLE = "Recomendação automática do NeoAVA-ARA (teste)";
const AUTO_TIP_CONTENT =
  "Experimente a técnica Pomodoro: estude por 25 minutos com foco total e faça uma pausa de 5 minutos. " +
  "Repetir esse ciclo ajuda a manter a concentração e reduzir a procrastinação. 🍅";

export async function sendAutoTip(_prev: ActionState, _formData: FormData): Promise<ActionState> {
  const { profile } = await requireProfile("professor");
  const supabase = await createClient();

  const course = await getActiveCourse(profile.id);
  if (!course) return { error: "Sincronize uma turma antes de testar a recomendação automática." };

  const { data: rec, error: insertError } = await supabase
    .from("recommendations")
    .insert({
      teacher_id: profile.id,
      student_id: null,
      roster_email: null,
      course_id: course.id,
      constructo: null,
      title: AUTO_TIP_TITLE,
      content: AUTO_TIP_CONTENT,
      auto: true,
    })
    .select("id")
    .single();

  if (insertError || !rec) {
    return { error: insertError?.message ?? "Falha ao salvar a recomendação automática." };
  }

  try {
    const token = await getTeacherAccessToken(profile.id);
    const material = await createCourseWorkMaterial(token, course.google_course_id, {
      title: AUTO_TIP_TITLE,
      description: AUTO_TIP_CONTENT,
    });
    await supabase
      .from("recommendations")
      .update({ classroom_courseworkmaterial_id: material.id })
      .eq("id", rec.id);
  } catch (e) {
    return {
      success:
        "Recomendação automática (teste) salva no app, mas não foi possível publicar no Google Classroom: " +
        (e instanceof Error ? e.message : "erro desconhecido"),
    };
  }

  return { success: "Recomendação automática (teste) enviada para toda a turma e publicada no Google Classroom!" };
}

/** Dispara a recomendação automática real (por construto, uma por aluno) para a turma
 * ativa do professor, agora — a mesma lógica que o cron semanal roda pra
 * todas as turmas (ver app/api/cron/auto-tip/route.ts e lib/autoTip.ts). */
export async function runAutoTipNow(_prev: ActionState, _formData: FormData): Promise<ActionState> {
  const { profile } = await requireProfile("professor");
  const course = await getActiveCourse(profile.id);
  if (!course) return { error: "Sincronize uma turma antes de rodar a recomendação automática." };

  const result = await runAutoTipForCourse(course.id);

  if (result.sent.length === 0 && result.errors.length > 0) {
    return { error: result.errors.join(" | ") };
  }

  const parts = [`${result.sent.length} aluno(s) receberam recomendação automática`, `${result.skipped} sem necessidade/pausa`];
  if (result.errors.length > 0) parts.push(`avisos: ${result.errors.join(" | ")}`);
  return { success: parts.join(" · ") + "." };
}

// ─────────────────────────────────────────────
// Rodadas de aplicação (pré/pós dentro do app) — ver 0011 e lib/rounds.ts
// ─────────────────────────────────────────────

/** Abre uma rodada para a turma ativa. Enquanto ela estiver aberta, toda
 * resposta enviada no app nasce marcada com esse round (app/actions/mslq.ts). */
export async function createRound(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile } = await requireProfile("professor");
  const course = await getActiveCourse(profile.id);
  if (!course) return { error: "Sincronize uma turma antes de abrir uma rodada." };

  const round = (formData.get("round") as string) || "";
  const name = ((formData.get("name") as string) || "").trim();
  const closesAt = ((formData.get("closes_at") as string) || "").trim();

  if (!["pre", "pos", "extra"].includes(round)) return { error: "Escolha o tipo da rodada." };
  if (!name) return { error: "Dê um nome à rodada (ex: Pré-teste — turma de 2026.1)." };

  const supabase = await createClient();

  // Duas janelas abertas ao mesmo tempo tornariam ambíguo em qual rodada cai a
  // resposta do aluno — getOpenRoundForCourse pegaria a mais recente e a outra
  // ficaria "aberta" sem nunca receber ninguém.
  const aberta = await getOpenRoundForCourse(course.id);
  if (aberta) {
    return { error: `A rodada "${aberta.name}" ainda está aberta. Feche-a antes de abrir outra.` };
  }

  const { error } = await supabase.from("application_rounds").insert({
    course_id: course.id,
    round: round as "pre" | "pos" | "extra",
    name,
    // <input type="datetime-local"> manda hora local sem fuso; o Date do
    // servidor interpreta como local dele, então guardamos só o fim do dia
    // escolhido quando vier data pura.
    closes_at: closesAt ? new Date(closesAt).toISOString() : null,
  });

  if (error) {
    // Erro típico de banco em que a migration 0011 ainda não rodou.
    if (/application_rounds/.test(error.message)) {
      return {
        error:
          "A tabela de rodadas não existe neste banco ainda — rode a migration " +
          "supabase/migrations/0011_application_rounds.sql no projeto Supabase.",
      };
    }
    return { error: error.message };
  }

  revalidatePath("/professor/rodadas");
  return { success: `Rodada "${name}" aberta. As respostas enviadas agora entram nela.` };
}

/** Fecha a rodada agora (closes_at = now). O histórico dela continua valendo:
 * as aplicações já enviadas seguem marcadas. */
export async function closeRound(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile } = await requireProfile("professor");
  const course = await getActiveCourse(profile.id);
  if (!course) return { error: "Turma não encontrada." };

  const roundId = (formData.get("round_id") as string) || "";
  if (!roundId) return { error: "Rodada não informada." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("application_rounds")
    .update({ closes_at: new Date().toISOString() })
    .eq("id", roundId)
    .eq("course_id", course.id); // a RLS já garante, isto é cinto e suspensório

  if (error) return { error: error.message };

  revalidatePath("/professor/rodadas");
  return { success: "Rodada fechada." };
}

/** Publica no Google Classroom o convite para responder a rodada aberta —
 * mesmo mecanismo (courseWorkMaterial) já usado pelas recomendações. */
export async function publishRoundInvite(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile } = await requireProfile("professor");
  const course = await getActiveCourse(profile.id);
  if (!course) return { error: "Turma não encontrada." };

  const roundId = (formData.get("round_id") as string) || "";
  const supabase = await createClient();
  const { data: round } = await supabase
    .from("application_rounds")
    .select("*")
    .eq("id", roundId)
    .eq("course_id", course.id)
    .maybeSingle();

  if (!round) return { error: "Rodada não encontrada." };

  const prazo = round.closes_at
    ? ` O prazo vai até ${new Date(round.closes_at).toLocaleDateString("pt-BR")}.`
    : "";

  // Modo lembrete: em vez da turma toda, só quem ainda não respondeu esta
  // rodada — publicado como material individual, então quem já respondeu nem
  // vê. É o que evita transformar cobrança em spam para a turma inteira.
  const apenasFaltantes = formData.get("apenas_faltantes") === "1";
  let studentEmails: string[] | undefined;

  if (apenasFaltantes) {
    const overview = await getRoundsOverview(course.id);
    const desta = overview.find((r) => r.round.id === round.id);
    const faltam = (desta?.participantes ?? []).filter((p) => !p.respondeu);
    if (faltam.length === 0) {
      return { success: "Todo mundo da turma já respondeu esta rodada — nada a lembrar." };
    }
    studentEmails = faltam.map((p) => p.email);
  }

  const title = apenasFaltantes
    ? `Lembrete: questionário de autorregulação — ${round.name}`
    : `Questionário de autorregulação — ${round.name}`;
  const description = apenasFaltantes
    ? `Você ainda não respondeu o questionário de autorregulação desta rodada.${prazo} ` +
      "São 34 afirmações em escala de 1 a 7, cerca de 10 minutos. Ao final você já vê o seu perfil nos 6 construtos."
    : `Responda o questionário de autorregulação da aprendizagem no NeoAVA-ARA.${prazo} ` +
      "São 34 afirmações em escala de 1 a 7, cerca de 10 minutos. Ao final você já vê o seu perfil nos 6 construtos.";

  try {
    const token = await getTeacherAccessToken(profile.id);
    await createCourseWorkMaterial(token, course.google_course_id, { title, description, studentEmails });
  } catch (e) {
    return {
      error:
        "Não foi possível publicar no Google Classroom: " +
        (e instanceof Error ? e.message : "erro desconhecido"),
    };
  }

  return {
    success: apenasFaltantes
      ? `Lembrete publicado no Classroom para ${studentEmails!.length} aluno(s) que ainda não responderam.`
      : "Convite publicado no Google Classroom para a turma.",
  };
}

/**
 * Lembra, pelo Classroom, os alunos que receberam recomendação e ainda não a
 * avaliaram. A avaliação é dado da pesquisa e a taxa de resposta espontânea é
 * baixa; o material é individual, então só quem está devendo recebe.
 *
 * É acionado pelo professor, não por cron: quem decide a hora de cobrar é
 * quem conhece a turma (e o plano gratuito da Vercel não sobra agendamento).
 */
const DIAS_PARA_LEMBRAR_AVALIACAO = 3;

export async function publishEvaluationReminder(
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  const { profile } = await requireProfile("professor");
  const course = await getActiveCourse(profile.id);
  if (!course) return { error: "Turma não encontrada." };

  const supabase = await createClient();
  const limite = new Date(Date.now() - DIAS_PARA_LEMBRAR_AVALIACAO * 24 * 60 * 60 * 1000).toISOString();

  const { data: recs } = await supabase
    .from("recommendations")
    .select("id, student_id, roster_email")
    .eq("course_id", course.id)
    .lte("created_at", limite);

  if (!recs || recs.length === 0) {
    return {
      success: `Nenhuma recomendação com mais de ${DIAS_PARA_LEMBRAR_AVALIACAO} dias para cobrar avaliação ainda.`,
    };
  }

  const [{ data: evals }, { data: enrollments }] = await Promise.all([
    supabase
      .from("recommendation_evaluations")
      .select("recommendation_id, student_id")
      .in(
        "recommendation_id",
        recs.map((r) => r.id)
      ),
    supabase.from("enrollments").select("student_id, profiles(id, email)").eq("course_id", course.id),
  ]);

  const alunos = (enrollments ?? [])
    .map((e) => (e as unknown as { profiles: { id: string; email: string } | null }).profiles)
    .filter((p): p is { id: string; email: string } => p !== null);
  const emailPorId = new Map(alunos.map((p) => [p.id, p.email]));
  const avaliou = new Set((evals ?? []).map((e) => `${e.recommendation_id}:${e.student_id}`));

  const devendo = new Set<string>();
  for (const rec of recs) {
    if (rec.student_id) {
      // Recomendação individual: só o aluno-alvo pode avaliar.
      const email = emailPorId.get(rec.student_id);
      if (email && !avaliou.has(`${rec.id}:${rec.student_id}`)) devendo.add(email);
    } else if (!rec.roster_email) {
      // Recomendação para a turma toda: qualquer matriculado pode avaliar.
      for (const aluno of alunos) {
        if (!avaliou.has(`${rec.id}:${aluno.id}`)) devendo.add(aluno.email);
      }
    }
  }

  if (devendo.size === 0) {
    return { success: "Todas as recomendações já foram avaliadas por quem as recebeu. 🎉" };
  }

  try {
    const token = await getTeacherAccessToken(profile.id);
    await createCourseWorkMaterial(token, course.google_course_id, {
      title: "Avalie as recomendações que você recebeu",
      description:
        "Você recebeu recomendações de estratégias de estudo no NeoAVA-ARA e ainda não avaliou. " +
        "São quatro perguntas rápidas, em Recomendações Recebidas, logo abaixo de cada recomendação. " +
        "Sua resposta é o que mostra ao professor quais recomendações realmente ajudam.",
      studentEmails: [...devendo],
    });
  } catch (e) {
    return {
      error:
        "Não foi possível publicar o lembrete no Google Classroom: " +
        (e instanceof Error ? e.message : "erro desconhecido"),
    };
  }

  return { success: `Lembrete publicado no Classroom para ${devendo.size} aluno(s) com avaliação pendente.` };
}
