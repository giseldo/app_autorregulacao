"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = {
  href: string;
  icon: string;
  label: string;
  badge?: number;
  /** Outras rotas em que este item fica ativo — quando ele abre uma seção com
   * abas (ex.: "Plano de estudo" cobre /aluno/metas e /aluno/desafios). */
  match?: string[];
};
export type NavSection = { title: string; items: NavItem[] };

/** O item ativo é o de href mais longo que casa com a rota atual. Sem isso,
 * "/aluno" ficaria ativo em toda página do aluno, e "/aluno/provas" junto com
 * "/aluno/provas/matematica". */
function activeHref(pathname: string, sections: NavSection[]) {
  let best: string | null = null;
  let bestLen = -1;
  for (const { items } of sections) {
    for (const { href, match = [] } of items) {
      for (const prefix of [href, ...match]) {
        const matches = pathname === prefix || pathname.startsWith(`${prefix}/`);
        if (matches && prefix.length > bestLen) {
          best = href;
          bestLen = prefix.length;
        }
      }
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
