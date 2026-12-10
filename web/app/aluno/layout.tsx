import type { ReactNode } from "react";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import type { NavSection } from "@/components/SidebarNav";
import type { TabGroup } from "@/components/SectionTabs";
import { CourseSwitcher } from "@/components/CourseSwitcher";
import { switchActiveStudentCourse } from "@/app/actions/aluno";
import { getActiveCourseForStudent, listCoursesForStudent } from "@/lib/studentData";

export default async function AlunoLayout({ children }: { children: ReactNode }) {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();

  const [{ data: recs }, { data: reads }, { data: notifications }, course, courses] = await Promise.all([
    supabase.from("recommendations").select("id"),
    supabase.from("recommendation_reads").select("recommendation_id").eq("student_id", profile.id),
    supabase
      .from("student_notifications")
      .select("id")
      .eq("student_id", profile.id)
      .is("read_at", null)
      .lte("scheduled_for", new Date().toISOString()),
    getActiveCourseForStudent(profile.id),
    listCoursesForStudent(profile.id),
  ]);

  const readIds = new Set((reads ?? []).map((r) => r.recommendation_id));
  const unread = (recs ?? []).filter((r) => !readIds.has(r.id)).length;
  const journeyUnread = notifications?.length ?? 0;

  const navSections: NavSection[] = [
    {
      title: "Início",
      items: [
        { href: "/aluno", icon: "🏠", label: "Minha Semana", badge: journeyUnread || undefined },
        { href: "/aluno/sala-de-aula", icon: "🎓", label: "Minhas atividades" },
      ],
    },
    {
      title: "Estudar",
      items: [
        {
          href: "/aluno/sessao",
          icon: "🎯",
          label: "Plano de estudo",
          match: ["/aluno/metas", "/aluno/desafios"],
        },
        { href: "/aluno/sugestoes", icon: "💡", label: "Recomendações", badge: unread || undefined },
      ],
    },
    {
      title: "Avaliar",
      items: [
        {
          href: "/aluno/questionarios",
          icon: "📝",
          label: "Questionários e resultados",
          match: [
            "/aluno/questionario",
            "/aluno/historico",
            "/aluno/bigfive",
            "/aluno/inteligencias",
            "/aluno/provas",
          ],
        },
      ],
    },
  ];

  // Cada instrumento tem a tela de responder e a de resultado: viram duas abas
  // de uma mesma seção, com volta para o hub /aluno/questionarios.
  const backToHub = { href: "/aluno/questionarios", label: "Todos os questionários" };
  const tabGroups: TabGroup[] = [
    {
      tabs: [
        { href: "/aluno/sessao", label: "⏱️ Estudar agora" },
        { href: "/aluno/metas", label: "🎯 Metas" },
        { href: "/aluno/desafios", label: "🧪 Desafios" },
      ],
    },
    {
      back: backToHub,
      tabs: [
        { href: "/aluno/questionario", label: "Responder" },
        { href: "/aluno/historico", label: "Histórico" },
      ],
    },
    {
      back: backToHub,
      tabs: [
        { href: "/aluno/bigfive", label: "Responder" },
        { href: "/aluno/bigfive/historico", label: "Histórico" },
      ],
    },
    {
      back: backToHub,
      tabs: [
        { href: "/aluno/inteligencias", label: "Responder" },
        { href: "/aluno/inteligencias/historico", label: "Histórico" },
      ],
    },
    {
      back: backToHub,
      tabs: [
        { href: "/aluno/provas", label: "Desempenho geral" },
        { href: "/aluno/provas/matematica", label: "📐 Matemática" },
        { href: "/aluno/provas/portugues", label: "📖 Português" },
      ],
    },
  ];

  return (
    <AppShell
      profile={profile}
      navSections={navSections}
      tabGroups={tabGroups}
      courseName={course?.name}
      courseSwitcher={
        course && courses.length > 1 ? (
          <CourseSwitcher courses={courses} activeId={course.id} action={switchActiveStudentCourse} />
        ) : null
      }
    >
      {children}
    </AppShell>
  );
}
