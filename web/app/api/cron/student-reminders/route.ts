import { NextResponse } from "next/server";
import { runStudentReminders } from "@/lib/studentReminders";

/** Gera lembretes internos diariamente. A mesma chave de deduplicacao impede
 * repeticoes se a Vercel reenviar a chamada. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  try {
    return NextResponse.json(await runStudentReminders());
  } catch (error) {
    console.error("[student-reminders] falha:", error);
    return NextResponse.json({ error: "Falha ao gerar lembretes." }, { status: 500 });
  }
}

