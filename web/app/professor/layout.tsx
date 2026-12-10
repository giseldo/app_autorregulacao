import type { ReactNode } from "react";
import { requireProfile } from "@/lib/auth";
import { getActiveCourse, listCoursesForTeacher } from "@/lib/professorData";
import { AppShell } from "@/components/AppShell";
import type { NavSection } from "@/components/SidebarNav";
import type { TabGroup } from "@/components/SectionTabs";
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
        { href: "/professor/dashboard", icon: "📊", label: "Visão geral" },
        { href: "/professor/dashboard-interacao", icon: "🤝", label: "Participação no Classroom" },
        { href: "/professor/dashboard-consolidado", icon: "🧭", label: "Antes × depois" },
      ],
    },
    {
      title: "Turma",
      items: [
        { href: "/professor/alunos", icon: "👥", label: "Alunos" },
        { href: "/professor/enviar-sugestao", icon: "✉️", label: "Nova recomendação" },
        { href: "/professor/rodadas", icon: "📅", label: "Coleta", match: ["/professor/importar"] },
      ],
    },
    {
      title: "Ajustes",
      items: [
        { href: "/professor/configuracoes", icon: "⚙️", label: "Configurações", match: ["/professor/turma"] },
      ],
    },
  ];

  // Telas que antes eram itens soltos do menu e agora são abas de um item só.
  const tabGroups: TabGroup[] = [
    {
      tabs: [
        { href: "/professor/rodadas", label: "Rodadas" },
        { href: "/professor/importar", label: "Importar planilha" },
      ],
    },
    {
      tabs: [
        { href: "/professor/configuracoes", label: "Geral" },
        { href: "/professor/turma", label: "Turmas do Classroom" },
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
        course && courses.length > 1 ? <CourseSwitcher courses={courses} activeId={course.id} action={switchActiveCourse} /> : null
      }
    >
      {children}
    </AppShell>
  );
}
