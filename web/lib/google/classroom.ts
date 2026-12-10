import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const CLASSROOM_BASE = "https://classroom.googleapis.com/v1";

export class GoogleTokenMissingError extends Error {
  constructor() {
    super("Você ainda não autorizou o acesso ao Google Classroom. Saia e faça login novamente como professor.");
  }
}

async function refreshAccessToken(refreshToken: string): Promise<string> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!res.ok) {
    throw new Error(`Falha ao renovar token do Google (${res.status}): ${await res.text()}`);
  }

  const json = (await res.json()) as { access_token: string };
  return json.access_token;
}

/** Busca o refresh_token guardado em google_tokens (ver 0002_rls.sql — só
 * acessível via service role) e troca por um access_token novo do Google. */
export async function getTeacherAccessToken(teacherId: string): Promise<string> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("google_tokens")
    .select("refresh_token")
    .eq("profile_id", teacherId)
    .maybeSingle();

  if (!data?.refresh_token) throw new GoogleTokenMissingError();
  return refreshAccessToken(data.refresh_token);
}

async function classroomFetch<T>(accessToken: string, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${CLASSROOM_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Erro na Classroom API (${res.status} ${path}): ${await res.text()}`);
  }

  return (await res.json()) as T;
}

export interface GoogleCourse {
  id: string;
  name: string;
}

export interface GoogleStudent {
  userId: string;
  profile: { name: { fullName: string }; emailAddress: string };
}

export async function listCourses(accessToken: string): Promise<GoogleCourse[]> {
  return listAllPages<GoogleCourse>(accessToken, "/courses?courseStates=ACTIVE&teacherId=me", "courses");
}

/** A API devolve os alunos em páginas (no máximo 30 por página, mesmo pedindo
 * mais), então é preciso seguir o nextPageToken para trazer a turma inteira. */
export async function listStudents(accessToken: string, courseId: string): Promise<GoogleStudent[]> {
  return listAllPages<GoogleStudent>(accessToken, `/courses/${courseId}/students`, "students");
}

export interface GoogleCourseWork {
  id: string;
  title: string;
  workType?: string;
  state?: string;
  assigneeMode?: "ALL_STUDENTS" | "INDIVIDUAL_STUDENTS";
  individualStudentsOptions?: { studentIds?: string[] };
  maxPoints?: number;
  creationTime?: string;
  /** Tópico da turma em que a atividade está (bimestre, avaliações...). */
  topicId?: string;
  dueDate?: { year: number; month: number; day: number };
  alternateLink?: string;
}

export interface GoogleStudentSubmission {
  id: string;
  courseWorkId: string;
  userId: string;
  state?: string; // CREATED | TURNED_IN | RETURNED | RECLAIMED_BY_STUDENT | STUDENT_EDITED_AFTER_TURN_IN
  late?: boolean;
  assignedGrade?: number;
  updateTime?: string;
}

export interface GoogleAnnouncement {
  id: string;
  text?: string;
  state?: string;
  assigneeMode?: "ALL_STUDENTS" | "INDIVIDUAL_STUDENTS";
  individualStudentsOptions?: { studentIds?: string[] };
  creationTime?: string;
  alternateLink?: string;
}

/** Padroniza uma atividade em 100 pontos antes da correção binária em lote. */
export async function setCourseWorkMaxPoints(
  accessToken: string,
  courseId: string,
  courseWorkId: string
): Promise<void> {
  await classroomFetch(
    accessToken,
    `/courses/${courseId}/courseWork/${courseWorkId}?updateMask=maxPoints`,
    { method: "PATCH", body: JSON.stringify({ maxPoints: 100 }) }
  );
}

/** Registra a nota final e a nota provisória exigida pelo Classroom. */
export async function gradeStudentSubmission(
  accessToken: string,
  courseId: string,
  courseWorkId: string,
  submissionId: string,
  grade: 0 | 100
): Promise<void> {
  await classroomFetch(
    accessToken,
    `/courses/${courseId}/courseWork/${courseWorkId}/studentSubmissions/${submissionId}` +
      `?updateMask=draftGrade%2CassignedGrade`,
    {
      method: "PATCH",
      body: JSON.stringify({ draftGrade: grade, assignedGrade: grade }),
    }
  );
}

/** Devolve a atividade ao aluno depois do lançamento da nota. */
export async function returnStudentSubmission(
  accessToken: string,
  courseId: string,
  courseWorkId: string,
  submissionId: string
): Promise<void> {
  await classroomFetch(
    accessToken,
    `/courses/${courseId}/courseWork/${courseWorkId}/studentSubmissions/${submissionId}:return`,
    { method: "POST", body: "{}" }
  );
}

async function listAllPages<T>(
  accessToken: string,
  path: string,
  key: string
): Promise<T[]> {
  const items: T[] = [];
  let pageToken: string | undefined;
  do {
    const sep = path.includes("?") ? "&" : "?";
    const data = await classroomFetch<Record<string, unknown>>(
      accessToken,
      `${path}${sep}pageSize=200${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`
    );
    items.push(...((data[key] as T[] | undefined) ?? []));
    pageToken = data.nextPageToken as string | undefined;
  } while (pageToken);
  return items;
}

/** Atividades (courseWork) publicadas na turma — base do Dashboard Interação. */
export async function listCourseWork(accessToken: string, courseId: string): Promise<GoogleCourseWork[]> {
  return listAllPages<GoogleCourseWork>(accessToken, `/courses/${courseId}/courseWork`, "courseWork");
}

/** Entregas de todos os alunos, para todas as atividades da turma de uma vez
 * (courseWorkId "-" é um curinga aceito pela Classroom API para isso). */
export async function listAllStudentSubmissions(
  accessToken: string,
  courseId: string
): Promise<GoogleStudentSubmission[]> {
  return listAllPages<GoogleStudentSubmission>(
    accessToken,
    `/courses/${courseId}/courseWork/-/studentSubmissions`,
    "studentSubmissions"
  );
}

/** Entregas de um único aluno. O filtro é aplicado pela própria API do
 * Classroom, para que o dashboard do estudante nunca carregue trabalhos dos
 * colegas nem mesmo na memória da função serverless. */
export async function listStudentSubmissionsForUser(
  accessToken: string,
  courseId: string,
  userId: string
): Promise<GoogleStudentSubmission[]> {
  return listAllPages<GoogleStudentSubmission>(
    accessToken,
    `/courses/${courseId}/courseWork/-/studentSubmissions?userId=${encodeURIComponent(userId)}`,
    "studentSubmissions"
  );
}

export interface GoogleTopic {
  topicId: string;
  name: string;
  updateTime?: string;
}

/** Tópicos da turma. Não derruba a tela se falhar: um professor que fez login
 * antes de o escopo classroom.topics.readonly existir ainda não tem permissão,
 * e aí as atividades só aparecem sem agrupamento até ele entrar de novo. */
export async function listTopics(accessToken: string, courseId: string): Promise<GoogleTopic[]> {
  try {
    return await listAllPages<GoogleTopic>(accessToken, `/courses/${courseId}/topics`, "topic");
  } catch (error) {
    console.warn("Não foi possível ler os tópicos da turma no Classroom:", error);
    return [];
  }
}

export async function listAnnouncements(accessToken: string, courseId: string): Promise<GoogleAnnouncement[]> {
  return listAllPages<GoogleAnnouncement>(accessToken, `/courses/${courseId}/announcements`, "announcements");
}

/**
 * Cria um courseWorkMaterial (o mesmo mecanismo que o Streamlit usava para
 * "enviar recomendação"). `studentEmails` vazio = para toda a turma; a Classroom API
 * aceita e-mail como identificador de aluno em individualStudentsOptions.
 */
export async function createCourseWorkMaterial(
  accessToken: string,
  courseId: string,
  params: { title: string; description: string; studentEmails?: string[] }
): Promise<{ id: string }> {
  const body: Record<string, unknown> = {
    title: params.title,
    description: params.description,
    state: "PUBLISHED",
  };

  if (params.studentEmails && params.studentEmails.length > 0) {
    body.assigneeMode = "INDIVIDUAL_STUDENTS";
    body.individualStudentsOptions = { studentIds: params.studentEmails };
  }

  return classroomFetch<{ id: string }>(accessToken, `/courses/${courseId}/courseWorkMaterials`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}
