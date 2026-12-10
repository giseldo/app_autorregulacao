"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; icon: string; label: string; badge?: number };
export type NavSection = { title: string; items: NavItem[] };

/** O item ativo é o de href mais longo que casa com a rota atual. Sem isso,
 * "/aluno" ficaria ativo em toda página do aluno, e "/aluno/provas" junto com
 * "/aluno/provas/matematica". */
function activeHref(pathname: string, sections: NavSection[]) {
  let best: string | null = null;
  for (const { items } of sections) {
    for (const { href } of items) {
      const matches = pathname === href || pathname.startsWith(`${href}/`);
      if (matches && (!best || href.length > best.length)) best = href;
    }
  }
  return best;
}

export function SidebarNav({ sections }: { sections: NavSection[] }) {
  const pathname = usePathname();
  const active = activeHref(pathname, sections);

  return (
    <div className="sidebar-nav">
      {sections.map((section) => (
        <div key={section.title} className="nav-section">
          <div className="nav-section-title">{section.title}</div>
          {section.items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`nav-item ${item.href === active ? "active" : ""}`}
              aria-current={item.href === active ? "page" : undefined}
            >
              <span className="icon">{item.icon}</span>
              {item.label}
              {!!item.badge && <span className="badge">{item.badge}</span>}
            </Link>
          ))}
        </div>
      ))}
    </div>
  );
}
