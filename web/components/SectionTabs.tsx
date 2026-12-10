"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type SectionTab = { href: string; label: string };
/** Grupo de telas irmãs que aparecem como abas no topo do conteúdo — a barra
 * lateral leva a um item só (ex.: "Plano de estudo") e as abas escolhem a
 * tela dentro dele. `back` é um link de volta para o hub, quando houver. */
export type TabGroup = { tabs: SectionTab[]; back?: { href: string; label: string } };

function matchLength(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`) ? href.length : -1;
}

/** Acha o grupo e a aba ativos pelo prefixo mais longo, igual ao SidebarNav —
 * assim "/aluno/bigfive/historico" ativa "Histórico", e não "Responder". */
function findActive(pathname: string, groups: TabGroup[]) {
  let best: { group: TabGroup; href: string; len: number } | null = null;
  for (const group of groups) {
    for (const { href } of group.tabs) {
      const len = matchLength(pathname, href);
      if (len > (best?.len ?? -1)) best = { group, href, len };
    }
  }
  return best;
}

export function SectionTabs({ groups }: { groups: TabGroup[] }) {
  const pathname = usePathname();
  const active = findActive(pathname, groups);
  if (!active) return null;

  return (
    <nav className="section-tabs" aria-label="Telas desta seção">
      {active.group.back && (
        <Link href={active.group.back.href} className="section-tabs-back">
          ← {active.group.back.label}
        </Link>
      )}
      <div className="section-tabs-list">
        {active.group.tabs.map((tab) => {
          const isActive = tab.href === active.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`section-tab ${isActive ? "active" : ""}`}
              aria-current={isActive ? "page" : undefined}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
