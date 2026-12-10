"use client";

import { useEffect, useState, type MouseEvent, type ReactNode } from "react";

/**
 * Moldura da barra lateral. No computador ela fica fixa à esquerda e este
 * componente não muda nada. Em telas pequenas (≤ 900px, ver globals.css) a
 * barra vira uma gaveta: uma barra no topo traz o botão ☰ e a gaveta desliza
 * por cima do conteúdo, com um fundo escuro que a fecha ao toque.
 *
 * O conteúdo da barra (links, menu do usuário, ação de sair) continua vindo do
 * AppShell, que é Server Component; aqui só fica o estado aberto/fechado.
 */
export function SidebarFrame({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    // Sem rolar a página por trás da gaveta aberta.
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  // Tocar num link da gaveta navega e já fecha a gaveta.
  function closeOnLink(event: MouseEvent<HTMLElement>) {
    if ((event.target as HTMLElement).closest("a")) setOpen(false);
  }

  return (
    <>
      <header className="mobile-topbar">
        <button
          type="button"
          className="mobile-menu-button"
          aria-label={open ? "Fechar menu" : "Abrir menu"}
          aria-expanded={open}
          aria-controls="app-sidebar"
          onClick={() => setOpen((value) => !value)}
        >
          <span className="mobile-menu-icon" aria-hidden="true" />
        </button>
        <span className="mobile-topbar-title">{title}</span>
      </header>

      <nav id="app-sidebar" className={`sidebar${open ? " is-open" : ""}`} onClick={closeOnLink}>
        {children}
      </nav>

      <div
        className={`sidebar-backdrop${open ? " is-open" : ""}`}
        aria-hidden="true"
        onClick={() => setOpen(false)}
      />
    </>
  );
}
