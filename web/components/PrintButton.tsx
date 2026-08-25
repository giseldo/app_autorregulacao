"use client";

/** Dispara a caixa de impressão do navegador — é assim que o relatório vira
 * PDF sem depender de biblioteca server-side: "Salvar como PDF" na própria
 * janela de impressão. */
export function PrintButton() {
  return (
    <button type="button" className="btn btn-primary btn-sm no-print" onClick={() => window.print()}>
      🖨️ Imprimir / Salvar como PDF
    </button>
  );
}
