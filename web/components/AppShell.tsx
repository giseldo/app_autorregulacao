import type { ReactNode } from "react";
import Link from "next/link";
import { signOut } from "@/app/actions/auth";
import type { Profile } from "@/lib/supabase/types";
import { SidebarNav, type NavSection } from "./SidebarNav";
import { Chatbot } from "./Chatbot";
import { SidebarFrame } from "./SidebarFrame";
import { SectionTabs, type TabGroup } from "./SectionTabs";

function initialsOf(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

export function AppShell({
  profile,
  navSections,
  courseName,
  courseSwitcher,
  tabGroups = [],
  children,
}: {
  profile: Profile;
  /** Menu da barra lateral, dividido em seções com título. */
  navSections: NavSection[];
  /** Turma do Google Classroom em uso, mostrada no topo da sidebar. */
  courseName?: string | null;
  /** Seletor de turma (só passado quando o professor tem mais de uma turma
   * sincronizada) — substitui o texto simples do nome da turma. */
  courseSwitcher?: ReactNode;
  /** Abas no topo do conteúdo para as seções que agrupam várias telas. */
  tabGroups?: TabGroup[];
  children: ReactNode;
}) {
  const isTeacher = profile.role === "professor";
  const profileHref = isTeacher ? "/professor/configuracoes" : "/aluno/perfil";
  const profileLabel = isTeacher ? "Configurações" : "Meu perfil";

  return (
    <div className="app-layout">
      <SidebarFrame title={courseName ?? "NeoAVA-ARA"}>
        <div className="sidebar-header">
          <div className="sidebar-logo">NeoAVA-ARA</div>
          <div className="sidebar-role">{isTeacher ? "Professor(a)" : "Aluno(a)"}</div>
          {courseSwitcher ? (
            <div className="sidebar-course-switcher">{courseSwitcher}</div>
          ) : (
            courseName && <div className="sidebar-course">🏫 {courseName}</div>
          )}
        </div>
        <SidebarNav sections={navSections} />

        {/* Conta no rodapé da barra: a turma ativa fica sozinha no topo, como
            contexto da página, e o menu do usuário abre para cima. */}
        <div className="sidebar-account">
          <details className="sidebar-user-menu">
            <summary className="sidebar-user" aria-label={`Abrir menu de ${profile.name}`}>
              <div className={`avatar avatar-${isTeacher ? "teacher" : "student"}`}>
                {initialsOf(profile.name)}
              </div>
              <div className="user-info">
                <div className="name">{profile.name}</div>
                <div className="email">{profile.email}</div>
              </div>
              <span className="user-menu-chevron" aria-hidden="true" />
            </summary>
            <div className="user-menu-popover">
              <Link href={profileHref} className="user-menu-item">
                <span aria-hidden="true">⚙️</span>
                {profileLabel}
              </Link>
              <Link href="/sobre" className="user-menu-item">
                <span aria-hidden="true">ℹ️</span>
                Sobre o sistema
              </Link>
              <form action={signOut}>
                <button type="submit" className="user-menu-item user-menu-signout">
                  <span aria-hidden="true">↪</span>
                  Sair
                </button>
              </form>
            </div>
          </details>
        </div>
      </SidebarFrame>
      <main className="main-content">
        <SectionTabs groups={tabGroups} />
        {children}
      </main>
      <Chatbot
        role={isTeacher ? "professor" : "aluno"}
        profileId={profile.id}
        profileName={profile.name}
      />
    </div>
  );
}
