import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

// Fonte da interface, servida pelo próprio app (next/font baixa no build, sem
// requisição ao Google no navegador). Exposta como --font-sans no globals.css.
const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "NeoAVA-ARA | Autorregulação da Aprendizagem",
  description: "Sistema de Autorregulação da Aprendizagem integrado ao Google Classroom",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={sans.variable}>
      <body>{children}</body>
    </html>
  );
}
