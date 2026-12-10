import type { ReactNode } from "react";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import type { NavSection } from "@/components/SidebarNav";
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
        { href: "/aluno/sala-de-aula", icon: "🎓", label: "Sala de Aula" },
      ],
    },
    {
      title: "Estudar",
      items: [
        { href: "/aluno/sessao", icon: "⏱️", label: "Sessão de Estudo" },
        { href: "/aluno/sugestoes", icon: "💡", label: "Recomendações", badge: unread || undefined },
        { href: "/aluno/metas", icon: "🎯", label: "Minhas Metas" },
        { href: "/aluno/desafios", icon: "🧪", label: "Meus Desafios" },
      ],
    },
    {
      title: "Questionários e provas",
      items: [
        { href: "/aluno/questionario", icon: "📝", label: "Questionário ARA" },
        { href: "/aluno/bigfive", icon: "🧠", label: "Questionário Big Five" },
        { href: "/aluno/inteligencias", icon: "🌟", label: "Inteligências Múltiplas" },
        { href: "/aluno/provas/matematica", icon: "📐", label: "Prova de Matemática" },
        { href: "/aluno/provas/portugues", icon: "📖", label: "Prova de Português" },
      ],
    },
    {
      title: "Meus resultados",
      items: [
        { href: "/aluno/historico", icon: "📈", label: "Histórico ARA" },
        { href: "/aluno/bigfive/historico", icon: "📊", label: "Histórico Big Five" },
        { href: "/aluno/inteligencias/historico", icon: "📊", label: "Histórico IM" },
        { href: "/aluno/provas", icon: "📊", label: "Dashboard Provas" },
      ],
    },
  ];

  return (
    <AppShell
      profile={profile}
      navSections={navSections}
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
