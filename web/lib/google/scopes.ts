// Escopos Google OAuth pedidos no login. Alunos só precisam de identidade
// básica; professores também precisam ler cursos/alunos do Classroom e criar
// courseWorkMaterials (para o envio de recomendações). Espelha o que o Streamlit
// pedia em 1_Principal.py, reduzido ao que o novo app realmente usa.
export const STUDENT_SCOPES = "openid email profile";

export const TEACHER_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/classroom.courses.readonly",
  "https://www.googleapis.com/auth/classroom.rosters.readonly",
  "https://www.googleapis.com/auth/classroom.profile.emails",
  "https://www.googleapis.com/auth/classroom.courseworkmaterials",
  // Dashboard Interação: ler atividades/entregas e lançar/devolver notas em lote.
  "https://www.googleapis.com/auth/classroom.coursework.students",
  "https://www.googleapis.com/auth/classroom.announcements.readonly",
  // Tópicos da turma ("Atividades 1º Bimestre", "Avaliações"), para agrupar
  // as atividades como o Classroom agrupa.
  "https://www.googleapis.com/auth/classroom.topics.readonly",
].join(" ");
