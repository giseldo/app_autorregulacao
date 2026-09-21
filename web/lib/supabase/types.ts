// Tipos manuais do schema (web/supabase/migrations). Gere via `supabase gen types
// typescript` quando o projeto Supabase estiver criado, para manter 100% em sincronia.
//
// IMPORTANTE: usar `type` (não `interface`) para as linhas de tabela.
// Interfaces não satisfazem estruturalmente `Record<string, unknown>`, e o
// SupabaseClient<Database> genérico exige isso para casar cada tabela — com
// `interface` todo Row/Insert/Update vira silenciosamente `never`.

export type Role = "aluno" | "professor";

export type Profile = {
  id: string;
  role: Role | null;
  name: string;
  email: string;
  avatar_url: string | null;
  created_at: string;
};

export type Course = {
  id: string;
  google_course_id: string;
  name: string;
  teacher_id: string;
  limite: number;
  created_at: string;
};

export type Enrollment = {
  course_id: string;
  student_id: string;
  created_at: string;
};

export type CourseRoster = {
  course_id: string;
  email: string;
  name: string;
  google_user_id: string;
  created_at: string;
};

export type GoogleTokenRow = {
  profile_id: string;
  refresh_token: string;
  updated_at: string;
};

export type MslqQuestion = {
  id_questao: string;
  tipo: string;
  constructo: string;
  dsc_questao: string;
  ordem: number;
  reversa: boolean;
};

export type MslqRound = "pre" | "pos" | "extra";

export type MslqApplication = {
  id: string;
  /** null quando importada por e-mail para um aluno que ainda não fez login (ver roster_email). */
  student_id: string | null;
  course_id: string | null;
  label: string | null;
  applied_at: string;
  /** E-mail/nome do respondente quando importado sem profile ainda (mesmo padrão de recommendations.roster_email). */
  roster_email: string | null;
  roster_name: string | null;
  /** Rodada da pesquisa (pré-teste/pós-teste/3ª aplicação); null quando respondida fora de qualquer rodada. */
  round: MslqRound | null;
  /** Rodada (application_rounds) em que a resposta foi enviada; null nas importadas de planilha. */
  round_id: string | null;
};

export type ApplicationRound = {
  id: string;
  course_id: string;
  round: MslqRound;
  name: string;
  opens_at: string;
  /** null = aberta até o professor fechar na mão. */
  closes_at: string | null;
  created_at: string;
};

export type GoalStatus = "ativa" | "concluida" | "abandonada";

export type StudyGoal = {
  id: string;
  student_id: string;
  course_id: string | null;
  /** Recomendação que originou a meta, quando ela nasce de uma recomendação recebida. */
  recommendation_id: string | null;
  constructo: string | null;
  titulo: string;
  detalhe: string | null;
  prazo: string | null;
  /** Dias da semana: 0=domingo ... 6=sabado. */
  dias_semana: number[];
  horario: string | null;
  duracao_minutos: number | null;
  local_estudo: string | null;
  plano_obstaculo: string | null;
  lembrete_ativo: boolean;
  status: GoalStatus;
  created_at: string;
  closed_at: string | null;
};

export type StudySessionStatus = "em_andamento" | "concluida" | "cancelada";

export type StudySession = {
  id: string;
  student_id: string;
  goal_id: string | null;
  course_id: string | null;
  conteudo: string;
  duracao_planejada_minutos: number;
  motivacao_antes: number | null;
  dificuldade_antes: number | null;
  started_at: string;
  completed_at: string | null;
  duracao_real_minutos: number | null;
  recuperacao_texto: string | null;
  aprendeu: string | null;
  duvida_restante: string | null;
  proximo_passo: string | null;
  status: StudySessionStatus;
};

export type StudentChallengeStatus = "ativa" | "concluida" | "ignorada";

export type StudentChallenge = {
  id: string;
  student_id: string;
  course_id: string | null;
  recommendation_id: string | null;
  constructo: string;
  titulo: string;
  instrucoes: string;
  prazo: string | null;
  status: StudentChallengeStatus;
  reflexao: string | null;
  created_at: string;
  completed_at: string | null;
};

export type WeeklyReview = {
  id: string;
  student_id: string;
  course_id: string;
  week_start: string;
  resumo_ia: string;
  inputs_snapshot: Record<string, unknown>;
  funcionou: string | null;
  obstaculo: string | null;
  proximo_ajuste: string | null;
  created_at: string;
  updated_at: string;
};

export type StudentNotificationKind = "agenda" | "prazo" | "revisao" | "sistema";

export type StudentNotification = {
  id: string;
  student_id: string;
  kind: StudentNotificationKind;
  titulo: string;
  corpo: string;
  href: string;
  scheduled_for: string;
  read_at: string | null;
  dedupe_key: string;
  created_at: string;
};

export type GoalCheckin = {
  id: string;
  goal_id: string;
  cumpriu: boolean;
  comentario: string | null;
  created_at: string;
};

export type Consent = {
  profile_id: string;
  versao: string;
  accepted_at: string;
};

export type MslqAnswer = {
  application_id: string;
  id_questao: string;
  valor: number;
};

export type RecommendationTemplate = {
  id: number;
  tipo: string;
  titulo: string;
  constructo_grupo: string;
  texto: string;
};

export type RecommendationTemplateConstruct = {
  template_id: number;
  constructo: string;
};

export type Recommendation = {
  id: string;
  teacher_id: string;
  student_id: string | null;
  /** E-mail de destino quando o alvo é um aluno do roster sem login/profile ainda. */
  roster_email: string | null;
  course_id: string;
  constructo: string | null;
  title: string;
  content: string;
  classroom_courseworkmaterial_id: string | null;
  auto: boolean;
  created_at: string;
};

export type RecommendationRead = {
  recommendation_id: string;
  student_id: string;
  read_at: string;
};

export type RecommendationEvaluation = {
  recommendation_id: string;
  student_id: string;
  clareza: number;
  satisfacao: number;
  recomendaria: number;
  resolveu_problema: number;
  created_at: string;
};

// ─────────────────────────── BIG FIVE ──────────────────────

export type BigFiveQuestion = {
  id_questao: string;
  fator: string;
  constructo: string;
  dsc_questao: string;
  ordem: number;
  reversa: boolean;
};

export type BigFiveApplication = {
  id: string;
  student_id: string;
  course_id: string | null;
  label: string | null;
  applied_at: string;
};

export type BigFiveAnswer = {
  application_id: string;
  id_questao: string;
  valor: number;
};

// ──────────────────── INTELIGÊNCIAS MÚLTIPLAS ───────────────

export type ImQuestion = {
  id_questao: string;
  inteligencia: string;
  constructo: string;
  dsc_questao: string;
  ordem: number;
  reversa: boolean;
};

export type ImApplication = {
  id: string;
  student_id: string;
  course_id: string | null;
  label: string | null;
  applied_at: string;
};

export type ImAnswer = {
  application_id: string;
  id_questao: string;
  valor: number;
};

export type LlmSettingsRow = {
  id: true;
  provider: string;
  model: string;
  api_key: string | null;
  base_url: string | null;
  updated_at: string;
  updated_by: string | null;
};

export type UserLlmSettingsRow = {
  profile_id: string;
  provider: string;
  model: string;
  api_key_secret_id: string | null;
  base_url: string | null;
  updated_at: string;
};

type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<Profile, Partial<Profile> & { id: string; name: string; email: string }>;
      courses: Table<Course, Partial<Course> & { google_course_id: string; name: string; teacher_id: string }>;
      enrollments: Table<Enrollment, Partial<Enrollment> & { course_id: string; student_id: string }>;
      course_roster: Table<
        CourseRoster,
        Partial<CourseRoster> & { course_id: string; email: string; name: string; google_user_id: string }
      >;
      google_tokens: Table<GoogleTokenRow, GoogleTokenRow>;
      mslq_questions: Table<MslqQuestion, MslqQuestion>;
      mslq_applications: Table<MslqApplication, Partial<MslqApplication>>;
      application_rounds: Table<
        ApplicationRound,
        Partial<ApplicationRound> & { course_id: string; round: MslqRound; name: string }
      >;
      mslq_answers: Table<MslqAnswer, MslqAnswer>;
      consents: Table<Consent, Partial<Consent> & { profile_id: string; versao: string }>;
      study_goals: Table<StudyGoal, Partial<StudyGoal> & { student_id: string; titulo: string }>;
      goal_checkins: Table<GoalCheckin, Partial<GoalCheckin> & { goal_id: string; cumpriu: boolean }>;
      study_sessions: Table<
        StudySession,
        Partial<StudySession> & {
          student_id: string;
          conteudo: string;
          duracao_planejada_minutos: number;
        }
      >;
      student_challenges: Table<
        StudentChallenge,
        Partial<StudentChallenge> & {
          student_id: string;
          constructo: string;
          titulo: string;
          instrucoes: string;
        }
      >;
      weekly_reviews: Table<
        WeeklyReview,
        Partial<WeeklyReview> & {
          student_id: string;
          course_id: string;
          week_start: string;
          resumo_ia: string;
        }
      >;
      student_notifications: Table<
        StudentNotification,
        Partial<StudentNotification> & {
          student_id: string;
          kind: StudentNotificationKind;
          titulo: string;
          corpo: string;
          dedupe_key: string;
        }
      >;
      recommendation_templates: Table<RecommendationTemplate, RecommendationTemplate>;
      recommendation_template_constructs: Table<RecommendationTemplateConstruct, RecommendationTemplateConstruct>;
      recommendations: Table<
        Recommendation,
        Partial<Recommendation> & { teacher_id: string; course_id: string; title: string; content: string }
      >;
      recommendation_reads: Table<
        RecommendationRead,
        Partial<RecommendationRead> & { recommendation_id: string; student_id: string }
      >;
      recommendation_evaluations: Table<
        RecommendationEvaluation,
        Partial<RecommendationEvaluation> & {
          recommendation_id: string;
          student_id: string;
          clareza: number;
          satisfacao: number;
          recomendaria: number;
          resolveu_problema: number;
        }
      >;
      prova_questoes: Table<
        { id: number; disciplina: string; enunciado: string; alt_a: string; alt_b: string; alt_c: string; alt_d: string; correta: string; ordem: number },
        { disciplina: string; enunciado: string; alt_a: string; alt_b: string; alt_c: string; alt_d: string; correta: string; ordem: number }
      >;
      prova_aplicacoes: Table<
        { id: string; student_id: string; course_id: string | null; disciplina: string; label: string | null; applied_at: string },
        { student_id: string; disciplina: string; course_id?: string | null; label?: string | null }
      >;
      prova_respostas: Table<
        { application_id: string; questao_id: number; resposta: string },
        { application_id: string; questao_id: number; resposta: string }
      >;
      bigfive_questions: Table<BigFiveQuestion, BigFiveQuestion>;
      bigfive_applications: Table<BigFiveApplication, Partial<BigFiveApplication> & { student_id: string }>;
      bigfive_answers: Table<BigFiveAnswer, BigFiveAnswer>;
      im_questions: Table<ImQuestion, ImQuestion>;
      im_applications: Table<ImApplication, Partial<ImApplication> & { student_id: string }>;
      im_answers: Table<ImAnswer, ImAnswer>;
      llm_settings: Table<LlmSettingsRow, Partial<LlmSettingsRow> & { id: true }>;
      user_llm_settings: Table<
        UserLlmSettingsRow,
        Partial<UserLlmSettingsRow> & { profile_id: string; provider: string; model: string }
      >;
    };
    Views: Record<string, never>;
    Functions: {
      set_user_llm_api_key: {
        Args: { p_profile_id: string; p_api_key: string };
        Returns: string;
      };
      get_user_llm_api_key: {
        Args: { p_profile_id: string };
        Returns: string | null;
      };
    };
  };
};
