-- ============================================================
-- Provas de Matemática e Língua Portuguesa — Ensino Médio
-- Múltipla escolha (A/B/C/D), pontuação simples + escala SAEB.
-- ============================================================

CREATE TABLE prova_questoes (
  id         serial      PRIMARY KEY,
  disciplina text        NOT NULL CHECK (disciplina IN ('matematica', 'portugues')),
  enunciado  text        NOT NULL,
  alt_a      text        NOT NULL,
  alt_b      text        NOT NULL,
  alt_c      text        NOT NULL,
  alt_d      text        NOT NULL,
  correta    char(1)     NOT NULL CHECK (correta IN ('A','B','C','D')),
  ordem      integer     NOT NULL
);

CREATE TABLE prova_aplicacoes (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id  uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  course_id   uuid        REFERENCES courses(id) ON DELETE SET NULL,
  disciplina  text        NOT NULL CHECK (disciplina IN ('matematica', 'portugues')),
  label       text,
  applied_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE prova_respostas (
  application_id uuid     NOT NULL REFERENCES prova_aplicacoes(id) ON DELETE CASCADE,
  questao_id     integer  NOT NULL REFERENCES prova_questoes(id),
  resposta       char(1)  NOT NULL CHECK (resposta IN ('A','B','C','D')),
  PRIMARY KEY (application_id, questao_id)
);

-- ─────────────────────────────── RLS ───────────────────────

ALTER TABLE prova_questoes    ENABLE ROW LEVEL SECURITY;
ALTER TABLE prova_aplicacoes  ENABLE ROW LEVEL SECURITY;
ALTER TABLE prova_respostas   ENABLE ROW LEVEL SECURITY;

CREATE POLICY "prova_questoes_public_read"
  ON prova_questoes FOR SELECT USING (true);

CREATE POLICY "prova_aplicacoes_own_read"
  ON prova_aplicacoes FOR SELECT
  USING (student_id = auth.uid() OR public.is_teacher_of_student(student_id));

CREATE POLICY "prova_aplicacoes_own_insert"
  ON prova_aplicacoes FOR INSERT
  WITH CHECK (student_id = auth.uid());

CREATE POLICY "prova_respostas_read"
  ON prova_respostas FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM prova_aplicacoes a
      WHERE a.id = application_id
        AND (a.student_id = auth.uid() OR public.is_teacher_of_student(a.student_id))
    )
  );

CREATE POLICY "prova_respostas_insert"
  ON prova_respostas FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM prova_aplicacoes a
      WHERE a.id = application_id AND a.student_id = auth.uid()
    )
  );

-- ─────────────────── SEED: MATEMÁTICA (10 questões) ────────

INSERT INTO prova_questoes (disciplina, enunciado, alt_a, alt_b, alt_c, alt_d, correta, ordem) VALUES
('matematica',
 'Em uma turma de 40 alunos, 30% são meninos. Quantas meninas há na turma?',
 '12', '20', '28', '30', 'C', 1),
('matematica',
 'Um triângulo tem base 10 cm e altura 6 cm. Qual é sua área?',
 '30 cm²', '60 cm²', '16 cm²', '32 cm²', 'A', 2),
('matematica',
 'A função f(x) = 2x + 5 tem valor f(3) igual a:',
 '8', '10', '11', '13', 'C', 3),
('matematica',
 'Os três primeiros termos de uma PA são 3, 7 e 11. Qual é o 10º termo?',
 '35', '39', '43', '47', 'B', 4),
('matematica',
 'As notas de um aluno foram 6, 7, 8 e 9. Qual é a média aritmética simples?',
 '7,0', '7,5', '8,0', '8,5', 'B', 5),
('matematica',
 'Quais são as raízes da equação x² − 5x + 6 = 0?',
 'x = 1 e x = 6', 'x = 2 e x = 3', 'x = −2 e x = −3', 'x = 1 e x = −6', 'B', 6),
('matematica',
 'Dois triângulos são semelhantes. O lado do maior mede 15 cm e o correspondente do menor mede 5 cm. Qual é a razão de semelhança (menor:maior)?',
 '1:2', '1:3', '2:5', '3:5', 'B', 7),
('matematica',
 'O volume de um cubo com aresta 4 cm é:',
 '16 cm³', '32 cm³', '48 cm³', '64 cm³', 'D', 8),
('matematica',
 'O valor de log₂(32) é:',
 '4', '5', '6', '8', 'B', 9),
('matematica',
 'Em um triângulo retângulo com catetos de medidas 3 cm e 4 cm, a hipotenusa mede:',
 '5 cm', '7 cm', '12 cm', '25 cm', 'A', 10);

-- ─────────────────── SEED: PORTUGUÊS (10 questões) ─────────

INSERT INTO prova_questoes (disciplina, enunciado, alt_a, alt_b, alt_c, alt_d, correta, ordem) VALUES
('portugues',
 'Em "A vida é um sopro", a figura de linguagem utilizada é:',
 'Metonímia', 'Antítese', 'Metáfora', 'Hipérbole', 'C', 1),
('portugues',
 'Assinale a alternativa em que o uso da crase está CORRETO:',
 'Vou à escola todos os dias', 'Ela chegou à pé', 'Refiro-me à você', 'Fui à João', 'A', 2),
('portugues',
 'Assinale a alternativa com concordância verbal CORRETA em relação ao verbo "fazer" indicando tempo decorrido:',
 'Fazem dois anos que não te vejo', 'Faz dois anos que não te vejo', 'Fizeram dois anos que não te vejo', 'Faziam dois anos que não te vejo', 'B', 3),
('portugues',
 'No texto "O discurso do político foi prolixo", a palavra "prolixo" significa:',
 'Objetivo e direto', 'Extenso e cansativo', 'Criativo e envolvente', 'Técnico e preciso', 'B', 4),
('portugues',
 'Um texto que narra eventos em ordem cronológica, com personagens e conflito, pertence ao tipo textual:',
 'Dissertativo-argumentativo', 'Injuntivo', 'Descritivo', 'Narrativo', 'D', 5),
('portugues',
 'Assinale a opção em que o verbo "preferir" está empregado com a regência CORRETA:',
 'Prefiro a praia do que o campo', 'Prefiro a praia ao campo', 'Prefiro a praia mais que o campo', 'Prefiro a praia em relação ao campo', 'B', 6),
('portugues',
 'Sobre o Romantismo brasileiro, assinale a alternativa CORRETA:',
 'Valorizava objetividade, linguagem formal e temas greco-romanos', 'Caracterizava-se por subjetivismo, idealização e exaltação da natureza e da pátria', 'Focava em crítica social, realismo e análise psicológica das personagens', 'Usava linguagem coloquial, humor e nacionalismo crítico', 'B', 7),
('portugues',
 'Qual é o antônimo de "euforia"?',
 'Alegria', 'Animação', 'Depressão', 'Energia', 'C', 8),
('portugues',
 'Assinale a alternativa em que a vírgula está CORRETAMENTE empregada:',
 'João, foi ao mercado', 'Maria comprou pão, leite e ovos', 'Ontem, fui, ao cinema', 'Ela disse, que estava cansada', 'B', 9),
('portugues',
 'Quando um texto faz referência ou diálogo com outro texto, estabelece-se uma relação chamada de:',
 'Paráfrase', 'Intertextualidade', 'Paródia', 'Resumo', 'B', 10);
