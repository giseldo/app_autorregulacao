-- ============================================================
-- BIG FIVE (personalidade) e INTELIGÊNCIAS MÚLTIPLAS (Gardner)
-- Tabelas independentes das MSLQ para preservar a escala 1-5.
-- ============================================================

-- ─────────────────────────────── BIG FIVE ──────────────────

CREATE TABLE bigfive_questions (
  id_questao  text        PRIMARY KEY,
  fator       text        NOT NULL,
  constructo  text        NOT NULL,  -- igual ao fator, mantém padrão da lib
  dsc_questao text        NOT NULL,
  ordem       integer     NOT NULL UNIQUE,
  reversa     boolean     NOT NULL DEFAULT false
);

CREATE TABLE bigfive_applications (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id  uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  course_id   uuid        REFERENCES courses(id) ON DELETE SET NULL,
  label       text,
  applied_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE bigfive_answers (
  application_id uuid     NOT NULL REFERENCES bigfive_applications(id) ON DELETE CASCADE,
  id_questao     text     NOT NULL REFERENCES bigfive_questions(id_questao),
  valor          smallint NOT NULL CHECK (valor BETWEEN 1 AND 5),
  PRIMARY KEY (application_id, id_questao)
);

-- ─────────────────────────── INTELIGÊNCIAS MÚLTIPLAS ───────

CREATE TABLE im_questions (
  id_questao    text        PRIMARY KEY,
  inteligencia  text        NOT NULL,
  constructo    text        NOT NULL,  -- igual à inteligencia
  dsc_questao   text        NOT NULL,
  ordem         integer     NOT NULL UNIQUE,
  reversa       boolean     NOT NULL DEFAULT false
);

CREATE TABLE im_applications (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id  uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  course_id   uuid        REFERENCES courses(id) ON DELETE SET NULL,
  label       text,
  applied_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE im_answers (
  application_id uuid     NOT NULL REFERENCES im_applications(id) ON DELETE CASCADE,
  id_questao     text     NOT NULL REFERENCES im_questions(id_questao),
  valor          smallint NOT NULL CHECK (valor BETWEEN 1 AND 5),
  PRIMARY KEY (application_id, id_questao)
);

-- ─────────────────────────────────── RLS ───────────────────

ALTER TABLE bigfive_questions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE bigfive_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE bigfive_answers      ENABLE ROW LEVEL SECURITY;
ALTER TABLE im_questions         ENABLE ROW LEVEL SECURITY;
ALTER TABLE im_applications      ENABLE ROW LEVEL SECURITY;
ALTER TABLE im_answers           ENABLE ROW LEVEL SECURITY;

-- Perguntas são públicas (leitura)
CREATE POLICY "bigfive_questions_public_read"
  ON bigfive_questions FOR SELECT USING (true);

CREATE POLICY "im_questions_public_read"
  ON im_questions FOR SELECT USING (true);

-- Aplicações: aluno lê/insere as próprias; professor lê dos seus alunos
CREATE POLICY "bigfive_applications_own_read"
  ON bigfive_applications FOR SELECT
  USING (student_id = auth.uid()
    OR is_teacher_of_student(auth.uid(), student_id));

CREATE POLICY "bigfive_applications_own_insert"
  ON bigfive_applications FOR INSERT
  WITH CHECK (student_id = auth.uid());

CREATE POLICY "im_applications_own_read"
  ON im_applications FOR SELECT
  USING (student_id = auth.uid()
    OR is_teacher_of_student(auth.uid(), student_id));

CREATE POLICY "im_applications_own_insert"
  ON im_applications FOR INSERT
  WITH CHECK (student_id = auth.uid());

-- Respostas: acesso via aplicação
CREATE POLICY "bigfive_answers_read"
  ON bigfive_answers FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM bigfive_applications a
      WHERE a.id = application_id
        AND (a.student_id = auth.uid()
          OR is_teacher_of_student(auth.uid(), a.student_id))
    )
  );

CREATE POLICY "bigfive_answers_insert"
  ON bigfive_answers FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM bigfive_applications a
      WHERE a.id = application_id AND a.student_id = auth.uid()
    )
  );

CREATE POLICY "im_answers_read"
  ON im_answers FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM im_applications a
      WHERE a.id = application_id
        AND (a.student_id = auth.uid()
          OR is_teacher_of_student(auth.uid(), a.student_id))
    )
  );

CREATE POLICY "im_answers_insert"
  ON im_answers FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM im_applications a
      WHERE a.id = application_id AND a.student_id = auth.uid()
    )
  );

-- ─────────────────── SEED: BIG FIVE (20 itens, escala 1-5) ─

INSERT INTO bigfive_questions (id_questao, fator, constructo, dsc_questao, ordem, reversa) VALUES
-- Neuroticismo (N)
('bf_n1', 'Neuroticismo', 'Neuroticismo', 'Me preocupo bastante com as coisas', 1, false),
('bf_n2', 'Neuroticismo', 'Neuroticismo', 'Me estresso facilmente diante de situações difíceis', 2, false),
('bf_n3', 'Neuroticismo', 'Neuroticismo', 'Costumo ficar ansioso(a) em situações de avaliação ou pressão', 3, false),
('bf_n4', 'Neuroticismo', 'Neuroticismo', 'Normalmente me sinto calmo(a) e tranquilo(a)', 4, true),
-- Extroversão (E)
('bf_e1', 'Extroversão', 'Extroversão', 'Gosto de estar rodeado(a) de pessoas e sou comunicativo(a)', 5, false),
('bf_e2', 'Extroversão', 'Extroversão', 'Tenho muita energia e entusiasmo no dia a dia', 6, false),
('bf_e3', 'Extroversão', 'Extroversão', 'Me sinto confortável sendo o centro das atenções', 7, false),
('bf_e4', 'Extroversão', 'Extroversão', 'Prefiro trabalhar sozinho(a) a trabalhar em grupo', 8, true),
-- Abertura à Experiência (O)
('bf_o1', 'Abertura à Experiência', 'Abertura à Experiência', 'Sou curioso(a) e gosto de aprender coisas novas', 9, false),
('bf_o2', 'Abertura à Experiência', 'Abertura à Experiência', 'Tenho muita imaginação e aprecio ideias criativas', 10, false),
('bf_o3', 'Abertura à Experiência', 'Abertura à Experiência', 'Me interesso por artes, música, literatura ou filosofia', 11, false),
('bf_o4', 'Abertura à Experiência', 'Abertura à Experiência', 'Prefiro rotinas conhecidas a situações novas e incertas', 12, true),
-- Agradabilidade (A)
('bf_a1', 'Agradabilidade', 'Agradabilidade', 'Confio nas pessoas e gosto de cooperar', 13, false),
('bf_a2', 'Agradabilidade', 'Agradabilidade', 'Costumo ser gentil, prestativo(a) e atencioso(a) com os outros', 14, false),
('bf_a3', 'Agradabilidade', 'Agradabilidade', 'Quando discordo de alguém, consigo chegar a um acordo', 15, false),
('bf_a4', 'Agradabilidade', 'Agradabilidade', 'Posso ser frio(a) ou indiferente com as pessoas', 16, true),
-- Conscienciosidade (C)
('bf_c1', 'Conscienciosidade', 'Conscienciosidade', 'Sou organizado(a) e gosto de planejamento', 17, false),
('bf_c2', 'Conscienciosidade', 'Conscienciosidade', 'Termino o que começo e cumpro prazos e compromissos', 18, false),
('bf_c3', 'Conscienciosidade', 'Conscienciosidade', 'Trabalho de forma cuidadosa e com atenção aos detalhes', 19, false),
('bf_c4', 'Conscienciosidade', 'Conscienciosidade', 'Deixo as coisas para depois com frequência (procrastinação)', 20, true);

-- ─────────────── SEED: INTELIGÊNCIAS MÚLTIPLAS (32 itens) ──

INSERT INTO im_questions (id_questao, inteligencia, constructo, dsc_questao, ordem, reversa) VALUES
-- Linguística
('im_l1', 'Linguística', 'Linguística', 'Gosto de ler e escrever com frequência', 1, false),
('im_l2', 'Linguística', 'Linguística', 'Me expresso bem tanto oralmente quanto por escrito', 2, false),
('im_l3', 'Linguística', 'Linguística', 'Aprendo melhor quando as instruções são dadas de forma verbal', 3, false),
('im_l4', 'Linguística', 'Linguística', 'Gosto de jogos de palavras, poesias ou trava-línguas', 4, false),
-- Lógico-Matemática
('im_m1', 'Lógico-Matemática', 'Lógico-Matemática', 'Gosto de resolver problemas matemáticos e lógicos', 5, false),
('im_m2', 'Lógico-Matemática', 'Lógico-Matemática', 'Penso em sequências, padrões e estruturas com facilidade', 6, false),
('im_m3', 'Lógico-Matemática', 'Lógico-Matemática', 'Me interesso por ciências, experimentos e dados', 7, false),
('im_m4', 'Lógico-Matemática', 'Lógico-Matemática', 'Prefiro raciocinar com argumentos lógicos antes de aceitar algo', 8, false),
-- Espacial
('im_e1', 'Espacial', 'Espacial', 'Consigo me orientar facilmente em novos lugares', 9, false),
('im_e2', 'Espacial', 'Espacial', 'Penso em imagens e tenho boa percepção visual do espaço', 10, false),
('im_e3', 'Espacial', 'Espacial', 'Gosto de desenhar, criar objetos ou montar esquemas visuais', 11, false),
('im_e4', 'Espacial', 'Espacial', 'Prefiro gráficos e ilustrações a textos corridos para aprender', 12, false),
-- Musical
('im_mu1', 'Musical', 'Musical', 'Percebo e lembro melodias e ritmos com facilidade', 13, false),
('im_mu2', 'Musical', 'Musical', 'Costumo cantarolar, bater o ritmo ou marcar tempo enquanto trabalho', 14, false),
('im_mu3', 'Musical', 'Musical', 'Me emociono com facilidade ao ouvir música', 15, false),
('im_mu4', 'Musical', 'Musical', 'Aprendo mais facilmente quando há música ou ritmo envolvidos', 16, false),
-- Corporal-Cinestésica
('im_k1', 'Corporal-Cinestésica', 'Corporal-Cinestésica', 'Aprendo melhor fazendo do que ouvindo ou lendo', 17, false),
('im_k2', 'Corporal-Cinestésica', 'Corporal-Cinestésica', 'Me destaco em esportes, dança ou atividades físicas', 18, false),
('im_k3', 'Corporal-Cinestésica', 'Corporal-Cinestésica', 'Uso bastante gestos e expressões corporais ao me comunicar', 19, false),
('im_k4', 'Corporal-Cinestésica', 'Corporal-Cinestésica', 'Fico inquieto(a) quando preciso ficar sentado(a) por muito tempo', 20, false),
-- Interpessoal
('im_inter1', 'Interpessoal', 'Interpessoal', 'Entendo facilmente o que as pessoas estão sentindo', 21, false),
('im_inter2', 'Interpessoal', 'Interpessoal', 'Gosto de trabalhar em equipe e colaborar com outros', 22, false),
('im_inter3', 'Interpessoal', 'Interpessoal', 'Tenho facilidade em liderar grupos ou mediar conflitos', 23, false),
('im_inter4', 'Interpessoal', 'Interpessoal', 'Aprendo melhor em grupo do que sozinho(a)', 24, false),
-- Intrapessoal
('im_intra1', 'Intrapessoal', 'Intrapessoal', 'Conheço bem meus pontos fortes e minhas limitações', 25, false),
('im_intra2', 'Intrapessoal', 'Intrapessoal', 'Prefiro trabalhar sozinho(a) e no meu próprio ritmo', 26, false),
('im_intra3', 'Intrapessoal', 'Intrapessoal', 'Reflito bastante sobre meus sentimentos e decisões', 27, false),
('im_intra4', 'Intrapessoal', 'Intrapessoal', 'Tenho objetivos claros e planos definidos para o meu futuro', 28, false),
-- Naturalista
('im_na1', 'Naturalista', 'Naturalista', 'Gosto de estar em contato com a natureza e o meio ambiente', 29, false),
('im_na2', 'Naturalista', 'Naturalista', 'Percebo detalhes do ambiente natural que outros costumam ignorar', 30, false),
('im_na3', 'Naturalista', 'Naturalista', 'Me interesso por biologia, ecologia ou ciências naturais', 31, false),
('im_na4', 'Naturalista', 'Naturalista', 'Organizo e classifico elementos naturais com facilidade', 32, false);
