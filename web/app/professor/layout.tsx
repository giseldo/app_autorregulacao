import type { ReactNode } from "react";
import { requireProfile } from "@/lib/auth";
import { getActiveCourse, listCoursesForTeacher } from "@/lib/professorData";
import { AppShell } from "@/components/AppShell";
import type { NavSection } from "@/components/SidebarNav";
import { CourseSwitcher } from "@/components/CourseSwitcher";
import { switchActiveCourse } from "@/app/actions/professor";

export default async function ProfessorLayout({ children }: { children: ReactNode }) {
  const { profile } = await requireProfile("professor");
  const [course, courses] = await Promise.all([
    getActiveCourse(profile.id),
    listCoursesForTeacher(profile.id),
  ]);

  const navSections: NavSection[] = [
    {
      title: "Painéis",
      items: [
        { href: "/professor/dashboard", icon: "📊", label: "Dashboard Autorregulação" },
        { href: "/professor/dashboard-interacao", icon: "🤝", label: "Dashboard Interação" },
        { href: "/professor/dashboard-consolidado", icon: "🧭", label: "Dashboard Consolidado" },
      ],
    },
    {
      title: "Turma e alunos",
      items: [
        { href: "/professor/alunos", icon: "👥", label: "Alunos" },
        { href: "/professor/enviar-sugestao", icon: "✉️", label: "Enviar Recomendação" },
        { href: "/professor/turma", icon: "🏫", label: "Turma" },
      ],
    },
    {
      title: "Coleta",
      items: [
        { href: "/professor/rodadas", icon: "📅", label: "Rodadas de Aplicação" },
        { href: "/professor/importar", icon: "📥", label: "Importar Questionário" },
      ],
    },
  ];

  return (
    <AppShell
      profile={profile}
      navSections={navSections}
      courseName={course?.name}
      courseSwitcher={
        course && courses.length > 1 ? <CourseSwitcher courses={courses} activeId={course.id} action={switchActiveCourse} /> : null
      }
    >
      {children}
    </AppShell>
  );
}
