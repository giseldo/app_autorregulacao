# Arquitetura

## Stack

- **Next.js 16 (App Router) + TypeScript + Tailwind CSS 4** — tudo em `web/`
- **Supabase** — Postgres + Auth (Google OAuth) + Row Level Security
- **Google Classroom API** — turmas, alunos, atividades/entregas, publicação de material
- **Chart.js / react-chartjs-2** — gráficos (radar, linha, barra)
- **Vercel** — hospedagem e cron semanal da recomendação automática
- **Vitest** — testes unitários de lógica pura (`lib/*.test.ts`)

## Estrutura de pastas (raiz efetiva: `web/`)

```
web/
├── app/
│   ├── aluno/            # telas do aluno (questionário, sugestões, metas, histórico, perfil)
│   ├── professor/        # telas do professor (dashboard, alunos, rodadas, consolidado, interação…)
│   ├── actions/          # Server Actions ("use server") — toda mutação passa por aqui
│   ├── api/              # rotas de API: chat (LLM), cron/auto-tip, export XLSX/CSV, auth callback
│   └── globals.css       # design system simples (cards, badges, alerts, tabelas)
├── components/           # componentes React (client quando precisam de estado)
├── lib/
│   ├── supabase/         # client.ts (browser) · server.ts (cookie/RLS) · admin.ts (service role)
│   ├── google/           # classroom.ts + scopes.ts (troca refresh token → access token)
│   ├── mslq.ts           # pontuação do MSLQ (inversão de itens reversos), alfa de Cronbach
│   ├── stats.ts          # t pareado, Wilcoxon, Welch, Pearson, Holm — puro, testado
│   ├── professorData.ts  # consultas agregadas das telas do professor
│   ├── studentData.ts    # turma ativa do aluno
│   └── …                 # autoTip, goals, rounds, consent, llm, chatContext…
├── proxy.ts              # "middleware" do Next 16 (renomeado): protege rotas pela sessão
└── supabase/migrations/  # 0001 → 0014, aplicar EM ORDEM
```

## Modelo de dados (resumo)

| Tabela | Papel |
| --- | --- |
| `profiles` | usuário (aluno/professor), espelho do `auth.users` |
| `courses`, `enrollments`, `course_roster` | turma sincronizada do Classroom; matriculados logados; roster bruto |
| `mslq_questions`, `mslq_applications`, `mslq_answers` | banco de questões; uma aplicação por resposta ao questionário; respostas item a item |
| `application_rounds` | janelas pré/pós/extra abertas pelo professor |
| `recommendation_templates(+_constructs)` | modelos de recomendação por construto (semeados em 0004/0008) |
| `recommendations`, `recommendation_reads`, `recommendation_evaluations` | recomendações enviadas; marcação de leitura; avaliação 1–7 em 4 itens |
| `study_goals`, `goal_checkins` | metas do aluno e registros de cumprimento (aderência) |
| `study_sessions` | sessões guiadas, duração e reflexão pós-estudo |
| `student_challenges` | microexperimentos personalizados por construto |
| `weekly_reviews` | revisão semanal gerada por IA e reflexão do aluno |
| `student_notifications` | lembretes internos idempotentes gerados pelo cron |
| `consents` | aceite do TCLE por versão do termo |
| `llm_settings` | provedor/modelo/chave do chatbot (editado pelo professor no app) |
| `google_tokens` | refresh token do Google por usuário para chamadas próprias à API |

## Decisões que costumam surpreender

- **RLS com helpers `SECURITY DEFINER`** (`is_teacher_of_course`, `is_enrolled`, `is_teacher_of_student`): políticas novas devem chamá-los em vez de fazer joins inline, que recursam entre `courses` e `enrollments`.
- **Tabelas sem RLS** (`google_tokens`, `course_roster`, `llm_settings`) só são escritas via `admin.ts` (service role, `server-only`) — nunca importar dele em Client Component.
- **Itens reversos do MSLQ são invertidos (`8 − valor`) na pontuação** (`lib/mslq.ts`). O app Streamlit antigo não invertia — números dos dois sistemas não batem de propósito.
- **Recomendação é dupla escrita sem transação**: primeiro a linha no banco, depois o material no Classroom (best-effort). Falha no Classroom mantém a recomendação e devolve aviso.
- **A recomendação automática tem cooldown de 7 dias** por aluno/construto para não spammar o Classroom; a recomendação solicitada pelo aluno tem cooldown próprio de 3 dias.
- **Lembretes da agenda** são preparados diariamente por `/api/cron/student-reminders`; `dedupe_key` impede duplicação. O estudante só lê e marca como visto, enquanto a service role é a única que cria as linhas.
- **Turma ativa**: cookie de override (`active_course_id` / `active_student_course_id`) apontando para curso próprio; senão a matrícula/sync mais recente. Ver `lib/professorData.ts` e `lib/studentData.ts`.
- **Dashboard Classroom do aluno**: `studentClassroomData.ts` revalida a matrícula, resolve somente o `google_user_id` daquele perfil e pede à API apenas as entregas desse usuário. O token do professor permanece em `google_tokens`; nenhum token, roster ou dado de colega é enviado ao navegador.
- **`next build` roda sem env vars**: toda rota que toca Supabase lê cookies/auth e vira dinâmica.

## Segurança e consentimento

- Login único via Google (Supabase Auth); escopos extras (Classroom read/write) são pedidos ao professor no momento do sync.
- O TCLE é **versionado**: mudou o texto (`TCLE_VERSAO` em `lib/consent.ts`), todos voltam a ver o termo. A action de envio do questionário revalida o aceite no servidor.
- Export CSV "formato longo" anonimiza respondentes com códigos (P001…), pronto para R/jamovi/SPSS.
