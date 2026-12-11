import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import {
  getActiveCourse,
  getCourseOverview,
  getConstructTimeline,
  getProfessorAlerts,
} from "@/lib/professorData";
import { ALL_CONSTRUCTS, weakestConstruct } from "@/lib/mslq";
import { AttentionList, type AttentionItem } from "@/components/AttentionList";
import { RadarChart } from "@/components/charts/RadarChart";
import { BarChart } from "@/components/charts/BarChart";
import { LineChart } from "@/components/charts/LineChart";

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

const PALETTE_DASHBOARD = [
  "#F59E0B", "#0EA5E9", "#8B5CF6", "#10B981", "#EF4444", "#EC4899", "#14B8A6",
  "#F97316", "#3B82F6", "#84CC16", "#A855F7", "#06B6D4", "#F43F5E",
];

function initialsOf(name: string) {
  return name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
}

export default async function DashboardPage() {
  const { profile } = await requireProfile("professor");
  const course = await getActiveCourse(profile.id);

  if (!course) {
    return (
      <>
        <div className="page-header">
          <h2>Visão geral 📊</h2>
          <p>Monitoramento da autorregulação da aprendizagem em tempo real.</p>
        </div>
        <div className="empty-state">
          <div className="icon">🏫</div>
          <p>
            Nenhuma turma sincronizada ainda. Vá em{" "}
            <Link href="/professor/turma" style={{ color: "var(--primary)" }}>
              Turma
            </Link>{" "}
            para importar sua turma do Google Classroom.
          </p>
        </div>
      </>
    );
  }

  const { students } = await getCourseOverview(course.id);
  const [timeline, alertas] = await Promise.all([
    getConstructTimeline(course.id),
    getProfessorAlerts(course.id, course.limite),
  ]);
  const withData = students.filter((s) => s.latest !== null);
  const avgAll = withData.length
    ? withData.reduce((acc, s) => acc + (s.overallScore ?? 0), 0) / withData.length
    : 0;
  const atRisk = withData.filter((s) => (s.overallScore ?? 0) < course.limite);

  // Uma lista só: o aluno abaixo do limite e o aluno com alerta (queda, metas)
  // são o mesmo aluno visto por critérios diferentes, então os motivos se juntam.
  const attention = new Map<string, AttentionItem>();
  const recipientOf = (s: (typeof students)[number]) => (s.profile ? s.profile.id : `email:${s.email}`);
  const itemFor = (s: (typeof students)[number]): AttentionItem => {
    const key = s.profile?.id ?? s.email;
    let item = attention.get(key);
    if (!item) {
      const weakest = s.latest ? weakestConstruct(s.latest.scores, course.limite) : null;
      item = {
        key,
        name: s.name,
        profileHref: `/professor/alunos/${s.profile ? s.profile.id : `email:${encodeURIComponent(s.email)}`}`,
        recipientId: recipientOf(s),
        reasons: [],
        weakest: weakest ? `${weakest.icon} ${weakest.label}` : null,
      };
      attention.set(key, item);
    }
    return item;
  };
  for (const s of atRisk) {
    itemFor(s).reasons.push({
      severity: "alta",
      text: `Média geral ${(s.overallScore ?? 0).toFixed(1)}, abaixo do limite (${course.limite}).`,
    });
  }
  for (const a of alertas) {
    const s = students.find((x) => x.profile?.id === a.studentId);
    if (!s) continue;
    itemFor(s).reasons.push({ severity: a.severity, text: a.detail });
  }
  const attentionItems = [...attention.values()].sort((a, b) => {
    const weight = (i: AttentionItem) => i.reasons.filter((r) => r.severity === "alta").length * 10 + i.reasons.length;
    return weight(b) - weight(a) || a.name.localeCompare(b.name, "pt-BR");
  });

  // O perfil de autorregulação não é uma foto única: já foram enviadas duas
  // medidas (pré-teste, antes da recomendação, e pós-teste, depois) — aqui
  // isolamos quem respondeu as duas pra mostrar se a turma evoluiu ou não.
  const withBothRounds = students.filter((s) => s.byRound.pre && s.byRound.pos);
  const THRESHOLD = 0.05;
  const evolucao = withBothRounds.map((s) => ({
    student: s,
    diff: s.byRound.pos!.overallScore - s.byRound.pre!.overallScore,
  }));
  const melhoraram = evolucao.filter((e) => e.diff > THRESHOLD);
  const pioraram = evolucao.filter((e) => e.diff < -THRESHOLD);
  const estaveis = evolucao.length - melhoraram.length - pioraram.length;

  const radarData = {
    labels: ALL_CONSTRUCTS.map((c) => c.label),
    datasets: [
      {
        label: "Turma",
        data: ALL_CONSTRUCTS.map((c) => {
          const vals = withData
            .map((s) => s.latest?.scores[c.constructo])
            .filter((v): v is number => v != null);
          return vals.length ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)) : 0;
        }),
        backgroundColor: "rgba(16,185,129,.18)",
        borderColor: "#10B981",
        pointBackgroundColor: "#10B981",
      },
    ],
  };

  const barData = {
    labels: ALL_CONSTRUCTS.map((c) => `${c.icon} ${c.label}`),
    datasets: [
      {
        label: "Média da turma",
        data: ALL_CONSTRUCTS.map((c) => {
          const vals = withData
            .map((s) => s.latest?.scores[c.constructo])
            .filter((v): v is number => v != null);
          return vals.length ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)) : 0;
        }),
        backgroundColor: "#4F46E5CC",
        borderRadius: 6,
      },
    ],
  };

  const radarOptions = {
    scales: { r: { min: 1, max: 7, ticks: { stepSize: 1, font: { size: 10 } } } },
    plugins: { legend: { display: false } },
  };
  const barOptions = {
    indexAxis: "y" as const,
    scales: { x: { min: 1, max: 7, ticks: { stepSize: 1 } } },
    plugins: { legend: { display: false } },
  };

  return (
    <>
      <div className="page-header">
        <h2>Visão geral 📊</h2>
        <p>
          Turma: <strong>{course.name}</strong> — monitoramento da autorregulação da aprendizagem.
        </p>
      </div>

      <div className="grid-4 mb-4">
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#EEF2FF" }}>👥</div>
          <div className="stat-content">
            <div className="label">Alunos</div>
            <div className="value">{students.length}</div>
            <div className="delta delta-up">{withData.length} com questionário respondido</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#ECFDF5" }}>📈</div>
          <div className="stat-content">
            <div className="label">Média Geral</div>
            <div className="value">{avgAll.toFixed(1)}</div>
            <div className={`delta ${avgAll >= course.limite ? "delta-up" : "delta-down"}`}>
              {avgAll >= course.limite ? "Satisfatório" : "Abaixo do esperado"}
            </div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#FEF2F2" }}>⚠️</div>
          <div className="stat-content">
            <div className="label">Precisam de atenção</div>
            <div className="value" style={{ color: attentionItems.length > 0 ? "var(--danger)" : "var(--secondary)" }}>
              {attentionItems.length}
            </div>
            <div className={`delta ${attentionItems.length > 0 ? "delta-down" : "delta-up"}`}>
              {attentionItems.length > 0 ? "Veja a lista abaixo" : "Tudo em ordem"}
            </div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#FFFBEB" }}>✉️</div>
          <div className="stat-content">
            <div className="label">Limite configurado</div>
            <div className="value">{course.limite}</div>
            <div className="delta text-muted">ajuste em Configurações › Turmas do Classroom</div>
          </div>
        </div>
      </div>

      <AttentionList items={attentionItems} />

      <div className="card mb-4">
        <div className="card-header">
          <h3>Antes × depois 🧭</h3>
          <Link href="/professor/dashboard-consolidado" className="btn btn-secondary btn-sm">
            Ver análise completa
          </Link>
        </div>
        <div className="card-body">
          {withBothRounds.length === 0 ? (
            <p className="text-sm text-muted">
              Ainda não há alunos com pré-teste e pós-teste para comparar. Abra uma rodada em{" "}
              <Link href="/professor/rodadas" style={{ color: "var(--primary)" }}>
                Coleta
              </Link>{" "}
              para marcar as respostas.
            </p>
          ) : (
            <div className="flex gap-4" style={{ flexWrap: "wrap" }}>
              <div className="delta delta-up" style={{ fontSize: 13 }}>
                🔺 {melhoraram.length} melhoraram
              </div>
              <div className="delta delta-down" style={{ fontSize: 13 }}>
                🔻 {pioraram.length} pioraram
              </div>
              <div className="delta text-muted" style={{ fontSize: 13 }}>
                ▪️ {estaveis} estáveis
              </div>
              <span className="text-xs text-muted">de {withBothRounds.length} aluno(s) com as duas medidas</span>
            </div>
          )}
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header">
          <h3>Evolução da turma ao longo do tempo</h3>
          <span className="text-xs text-muted">média por construto a cada dia de aplicação</span>
        </div>
        <div className="card-body">
          {timeline.length < 2 ? (
            <p className="text-sm text-muted">
              A visão longitudinal aparece quando houver aplicações em pelo menos dois dias diferentes — cada ponto
              é a média da turma nos construtos naquele dia.
            </p>
          ) : (
            <>
              <div className="chart-container" style={{ height: 320 }}>
                <LineChart
                  data={{
                    labels: timeline.map((t) => t.label),
                    datasets: ALL_CONSTRUCTS.map((c, i) => ({
                      label: c.label,
                      data: timeline.map((t) => {
                        const v = t.averages[c.constructo];
                        return v == null ? null : Number(v.toFixed(2));
                      }),
                      borderColor: PALETTE_DASHBOARD[i % PALETTE_DASHBOARD.length],
                      backgroundColor: PALETTE_DASHBOARD[i % PALETTE_DASHBOARD.length] + "22",
                      tension: 0.35,
                      pointRadius: 4,
                      spanGaps: true,
                    })),
                  }}
                  options={{
                    scales: { y: { min: 1, max: 7, ticks: { stepSize: 1 } } },
                    plugins: { legend: { position: "bottom" as const, labels: { boxWidth: 10, font: { size: 10 } } } },
                  }}
                />
              </div>
              <p className="text-xs text-muted mt-3">
                Cada ponto reúne as aplicações feitas naquele dia ({timeline.map((t) => `${t.label}: ${t.n}`).join(" · ")}).
                Linhas interrompidas significam dia sem resposta completa para o construto.
              </p>
            </>
          )}
        </div>
      </div>

      <div className="grid-2 mb-4">
        <div className="card">
          <div className="card-header">
            <h3>Radar — Perfil de Autorregulação (turma)</h3>
            <span className="text-xs text-muted">última aplicação de cada aluno</span>
          </div>
          <div className="card-body">
            <div className="chart-container">
              <RadarChart data={radarData} options={radarOptions} />
            </div>
          </div>
        </div>
        <div className="card">
          <div className="card-header">
            <h3>Alunos</h3>
            <Link href="/professor/enviar-sugestao" className="btn btn-primary btn-sm">
              + Recomendação
            </Link>
          </div>
          <div className="card-body" style={{ padding: 14 }}>
            {students.length === 0 && <p className="text-sm text-muted">Nenhum aluno matriculado ainda.</p>}
            {students.map((s) => {
              const score = s.overallScore;
              const cls = score == null ? "score-low" : score >= course.limite ? "score-high" : "score-low";
              const bothRounds = s.byRound.pre && s.byRound.pos;
              const diff = bothRounds ? s.byRound.pos!.overallScore - s.byRound.pre!.overallScore : null;
              const content = (
                <>
                  <div className="avatar avatar-student" style={{ width: 30, height: 30, fontSize: 11 }}>
                    {initialsOf(s.name)}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div className="font-semibold text-sm">
                      {s.name}
                      {!s.profile && <span className="text-xs text-muted"> ⏳</span>}
                    </div>
                    <div className="text-xs text-muted">
                      {s.applicationsCount > 0
                        ? `${s.applicationsCount} aplicação(ões)${s.latest ? ` · ${fmtDate(s.latest.application.applied_at)}` : ""}`
                        : "Sem respostas ainda"}
                    </div>
                    {diff != null && (
                      <div className={diff > THRESHOLD ? "delta-up" : diff < -THRESHOLD ? "delta-down" : "text-muted"} style={{ fontSize: 11 }}>
                        {diff > THRESHOLD ? "🔺" : diff < -THRESHOLD ? "🔻" : "▪️"} pré→pós {diff > 0 ? "+" : ""}
                        {diff.toFixed(1)}
                      </div>
                    )}
                  </div>
                  <span className={`score-badge ${cls}`}>{score != null ? score.toFixed(1) : "—"}</span>
                </>
              );
              return (
                <Link
                  key={s.email}
                  href={`/professor/alunos/${s.profile ? s.profile.id : `email:${encodeURIComponent(s.email)}`}`}
                  className={`student-mini ${score != null && score < course.limite ? "at-risk" : ""}`}
                >
                  {content}
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3>Médias por construto — turma (últimas aplicações)</h3>
        </div>
        <div className="card-body">
          <div className="chart-container" style={{ height: 420 }}>
            <BarChart data={barData} options={barOptions} />
          </div>
        </div>
      </div>
    </>
  );
}
