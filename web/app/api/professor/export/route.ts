import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  getCourseOverview,
  getLongFormatResponses,
  getRecommendationEvaluationsRaw,
} from "@/lib/professorData";
import { ALL_CONSTRUCTS } from "@/lib/mslq";
import { TCLE_VERSAO } from "@/lib/consent";

/**
 * Export da turma informada em ?course_id — só a turma do próprio professor
 * logado. Dois formatos, na mesma rota (uma função serverless a menos):
 *
 * - padrão: XLSX identificado, para o professor (escores por aluno +
 *   avaliações das recomendações);
 * - ?format=csv-longo: CSV item a item em formato longo, com o respondente
 *   identificado só por código (P001, P002…) — o formato que R/jamovi/SPSS
 *   esperam e que pode circular fora do app sem levar nome nem e-mail.
 *
 * O código de participante é o mesmo nos dois arquivos (coluna "Código" do
 * XLSX), então dá para religar os dois quando for necessário — e só quem tem
 * o XLSX consegue.
 */

/** Código anônimo estável: e-mails ordenados, P001 em diante. */
function participantCodes(emails: string[]): Map<string, string> {
  const ordenados = [...new Set(emails)].sort((a, b) => a.localeCompare(b));
  return new Map(ordenados.map((email, i) => [email, `P${String(i + 1).padStart(3, "0")}`]));
}

/** Uma célula CSV: aspas duplicadas e campo entre aspas quando necessário. */
function csvCell(value: string | number): string {
  const s = String(value);
  return /[",;\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(request: Request) {
  const { profile } = await requireProfile("professor");
  const { searchParams } = new URL(request.url);
  const courseId = searchParams.get("course_id") ?? "";

  const supabase = await createClient();
  const { data: course } = await supabase
    .from("courses")
    .select("*")
    .eq("id", courseId)
    .eq("teacher_id", profile.id)
    .maybeSingle();

  if (!course) {
    return NextResponse.json({ error: "Turma não encontrada." }, { status: 404 });
  }

  const { students } = await getCourseOverview(course.id);
  const codigos = participantCodes(students.map((s) => s.email));

  if (searchParams.get("format") === "csv-longo") {
    const rows = await getLongFormatResponses(course.id, codigos);
    const header = [
      "participante",
      "rodada",
      "aplicacao",
      "data",
      "item",
      "constructo",
      "valor",
      "valor_corrigido",
    ];
    const csv = [
      header.join(","),
      ...rows.map((r) => header.map((h) => csvCell(r[h as keyof typeof r])).join(",")),
    ].join("\r\n");

    const csvName = `${course.name.replace(/[^a-z0-9]+/gi, "_")}_neoava_longo.csv`;
    return new NextResponse(
      // BOM para o Excel abrir os acentos certos sem perguntar nada.
      new Uint8Array(Buffer.from("\ufeff" + csv, "utf-8")),
      {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${csvName}"`,
        },
      }
    );
  }

  const [evaluations, { data: consents }] = await Promise.all([
    getRecommendationEvaluationsRaw(course.id),
    // A RLS de consents deixa o professor ver o dos próprios alunos.
    supabase.from("consents").select("profile_id, accepted_at").eq("versao", TCLE_VERSAO),
  ]);
  const consentPorAluno = new Map((consents ?? []).map((c) => [c.profile_id, c.accepted_at]));

  const alunosSheet = students.map((s) => {
    const row: Record<string, string | number> = {
      "Código": codigos.get(s.email) ?? "",
      Nome: s.name,
      Email: s.email,
      "Aplicações": s.applicationsCount,
    };
    for (const c of ALL_CONSTRUCTS) {
      const v = s.latest?.scores[c.constructo];
      row[c.label] = v != null ? Number(v.toFixed(2)) : "";
    }
    row["Média geral"] = s.overallScore != null ? Number(s.overallScore.toFixed(2)) : "";
    row["Média pré-teste"] = s.byRound.pre ? Number(s.byRound.pre.overallScore.toFixed(2)) : "";
    row["Média pós-teste"] = s.byRound.pos ? Number(s.byRound.pos.overallScore.toFixed(2)) : "";
    row["Consentimento (TCLE)"] = s.profile ? (consentPorAluno.get(s.profile.id) ?? "não aceito") : "não aceito";
    return row;
  });

  const avaliacoesSheet = evaluations.map((e) => ({
    Aluno: e.studentName,
    Email: e.studentEmail,
    Construto: e.constructo ?? "",
    "Recomendação": e.title,
    Clareza: e.clareza,
    "Satisfação": e.satisfacao,
    Recomendaria: e.recomendaria,
    "Resolveu o problema": e.resolveu_problema,
    Data: e.created_at,
  }));

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(alunosSheet), "Alunos");
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(
      avaliacoesSheet.length > 0 ? avaliacoesSheet : [{ Aviso: "Nenhuma avaliação recebida ainda." }]
    ),
    "Avaliacoes"
  );

  const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;
  const filename = `${course.name.replace(/[^a-z0-9]+/gi, "_")}_neoava.xlsx`;

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
