# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## About

NeoAVA-ARA gives students and teachers a self-regulated-learning (autorregulação) dashboard integrated with Google Classroom, built around the MSLQ (Motivated Strategies for Learning Questionnaire — 44 items / 13 subscales). It supports Alana Viana Borges Neo's PhD research: the workflow is students apply the MSLQ (possibly more than once), the teacher sends recommendations targeting low-scoring constructs, and a later re-application shows whether the recommendation had an effect.

**The active application is the Next.js app in [web/](web/).** It replaced the original Streamlit app, which was removed from the repo (recoverable from the git tag `antes-da-remocao`). Besides the MSLQ (the research instrument), students can also answer Big Five, Inteligências Múltiplas and two short exams (Matemática/Português, SAEB-style) — these are secondary and not part of the pré × pós analysis.

## Running the app (web/)

```bash
cd web
npm install
npm run dev      # http://localhost:3000
npm run build    # production build + typecheck
npm run lint
npm run test      # vitest — pure logic only (lib/mslq.ts, lib/stats.ts), no Supabase/Next mocking
```

CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs lint/test/build on every push and PR to `main`, no env vars needed — every route that touches Supabase reads cookies/auth and is inherently dynamic, so `next build` never executes them at build time.

### Environment variables (`web/.env.local`, see `web/.env.example`)

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GROQ_API_KEY=
```

`GOOGLE_CLIENT_ID`/`SECRET` must be the **same** OAuth Web Client configured in the Supabase dashboard (Authentication → Providers → Google) — the app needs them again directly because Supabase does not persist/refresh the Google `provider_token` after login; [lib/google/classroom.ts](web/lib/google/classroom.ts) exchanges the stored `refresh_token` for a fresh access token itself on every Classroom API call.

`CRON_SECRET` (see below) is only required in the deployed Vercel project, not for local dev.

**Chatbot.** The 💬 widget ([components/Chatbot.tsx](web/components/Chatbot.tsx), mounted in [AppShell.tsx](web/components/AppShell.tsx) for both roles) is answered by [lib/llm.ts](web/lib/llm.ts) via [app/api/chat/route.ts](web/app/api/chat/route.ts), which picks a different system prompt per role (built from `ALL_CONSTRUCTS` in [lib/mslq.ts](web/lib/mslq.ts), so it always names the current 6 construtos, not the old 13-construct MSLQ). Provider/model/API key are a single app-wide row in `llm_settings` (service-role only, no RLS policies — same pattern as `google_tokens`), editable by the professor on `/professor/configuracoes` via [LlmSettingsForm.tsx](web/components/LlmSettingsForm.tsx) / [app/actions/llm.ts](web/app/actions/llm.ts); supported providers (Groq, DeepSeek, OpenRouter, xAI, Mistral and a custom "OpenAI compatível" endpoint — all OpenAI-compatible `/chat/completions`) are declared in [lib/llmProviders.ts](web/lib/llmProviders.ts), which has no `server-only` so it's safe to import from the client form too. `GROQ_API_KEY` in the env is only a bootstrap fallback used until someone saves a key through that screen. A saved key (global or personal) is only reused when the form leaves the key blank **and** the provider and effective endpoint are unchanged (`canReuseStoredKey` in [lib/llmProviders.ts](web/lib/llmProviders.ts)); only the `compativel` provider honors a custom `base_url`, the others always use the catalog URL.

**Automatic tips (real, scheduled).** [lib/autoTip.ts](web/lib/autoTip.ts) `runAutoTipForCourse()` looks at each enrolled student's most recent application, finds their lowest-scoring construct below the course's `limite`, and sends the matching `recommendation_templates` entry (`recommendations.auto = true`) — skipping a student/construct pair that already got an auto tip in the last 7 days. [app/api/cron/auto-tip/route.ts](web/app/api/cron/auto-tip/route.ts) runs this for every course, called weekly by Vercel Cron ([vercel.json](web/vercel.json), Mondays 08:00) and gated by a `CRON_SECRET` env var (Vercel injects it as `Authorization: Bearer $CRON_SECRET` automatically once the env var exists). The professor can also trigger it on-demand for their active course from `/professor/configuracoes` (`runAutoTipNow` in [app/actions/professor.ts](web/app/actions/professor.ts), via `AutoTipRunButton.tsx`). The old fixed-message test button (`sendAutoTip`/`AutoTipTestButton.tsx`) is kept separately, only to smoke-test Classroom publishing.

**Metas de estudo.** `study_goals` + `goal_checkins` ([0013](web/supabase/migrations/0013_study_goals.sql)) fecham o ciclo planejar → executar → refletir: o aluno cria a meta em `/aluno/metas` (opcionalmente ligada a uma recomendação recebida) e registra check-ins de "cumpri / não consegui". A proporção de check-ins cumpridos é a **aderência** — o dado que faltava para interpretar uma mudança no pré × pós, já que até aqui o app media se o construto mudou, mas não se o aluno chegou a fazer algo. A meta é do aluno: o professor lê (`is_teacher_of_student`, seção em `/professor/alunos/[id]`) e não escreve.

**Jornada do estudante.** A migration `20260825193841_student_learning_journey.sql` amplia a meta com agenda e acrescenta `study_sessions`, `student_challenges`, `weekly_reviews` e `student_notifications`. `/aluno` é a tela “Minha Semana”, que escolhe um próximo passo a partir da rodada, inbox, agenda e registros. Sessões e desafios são privados do aluno; o cron diário escreve lembretes com service role e o aluno apenas os lê/marca. A revisão com IA persiste um snapshot somente com contagens agregadas, não duplica os textos pessoais das sessões.

**Dashboard Classroom do aluno.** `/aluno/sala-de-aula` usa `studentClassroomData.ts`: revalida a matrícula com o cliente cookie-bound, resolve no roster somente o `google_user_id` do perfil logado e consulta `studentSubmissions` com o filtro `userId` da API. A página mostra concluídas, pendentes, atrasadas, avisos visíveis e notas lançadas; a “nota por entregas” é `entregues / atribuídas × 10`, explicitamente separada da nota oficial. O acesso continua usando o refresh token do professor, sempre no servidor — o estudante não recebe escopos extras nem qualquer token ou dado de colega. As atividades aparecem agrupadas pelos tópicos da turma no Classroom ("Atividades 1º Bimestre", "Avaliações"...), tanto aqui quanto no Dashboard Interação do professor: `listTopics` em [lib/google/classroom.ts](web/lib/google/classroom.ts) + `groupByTopic` em [lib/classroomTopics.ts](web/lib/classroomTopics.ts). Isso usa o escopo `classroom.topics.readonly`; um professor que fez login antes desse escopo existir precisa sair e entrar de novo — até lá `listTopics` devolve `[]` e a lista aparece sem agrupamento, em vez de quebrar.

**Consentimento (TCLE).** `consents` ([0012](web/supabase/migrations/0012_consents.sql)) guarda profile_id + versão + data. [lib/consent.ts](web/lib/consent.ts) tem o texto e o `TCLE_VERSAO` em vigor — **subir a versão faz todo mundo consentir de novo**, que é o comportamento correto quando o texto muda. O questionário do aluno só renderiza o formulário depois do aceite, e `submitMslqApplication` confere de novo antes de gravar. O texto atual é operacional e genérico de propósito: substitua pelo TCLE aprovado pelo CEP antes de a coleta valer como dado de pesquisa, sem inventar número de CAAE. Não há policy de update/delete — consentimento registrado não se edita.

**Rodadas de aplicação.** `application_rounds` ([0011](web/supabase/migrations/0011_application_rounds.sql)) é a janela de coleta que o professor abre em `/professor/rodadas`: enquanto ela está aberta, `submitMslqApplication` marca a resposta com `round` ('pre'/'pos'/'extra') **e** `round_id`, que é o que faz o questionário respondido dentro do app entrar na análise pré × pós (antes disso só a importação de planilha preenchia `round`). Fora de uma rodada o aluno ainda responde, só não fica marcado. A rodada é lida no servidor a partir da matrícula do aluno ([lib/rounds.ts](web/lib/rounds.ts)), nunca vem do formulário, e só pode haver uma aberta por turma. Os campos de rodada são adicionados ao INSERT condicionalmente, de propósito: num banco sem a 0011 aplicada, `getOpenRoundForStudent` devolve null e o envio continua funcionando como antes.

**Estatística.** [lib/stats.ts](web/lib/stats.ts) tem alfa de Cronbach, t pareado, Wilcoxon dos postos sinalizados (aproximação normal) e correção de Holm — tudo implementado à mão (Lanczos + beta incompleta + erfc) para não entrar biblioteca de estatística no bundle da função serverless. O Dashboard Consolidado usa isso na tabela de significância pré × pós, e `instrumentReliability()` em [lib/mslq.ts](web/lib/mslq.ts) calcula o alfa do próprio instrumento por construto dentro de `getCourseOverview`, sem query extra.

**Export.** `/api/professor/export?course_id=` (professor-only, verifies the course belongs to the caller) streams an `.xlsx` with two sheets — per-student construct scores (+ pré/pós averages) and raw recommendation-evaluation rows — built with the `xlsx` package already used for import. Linked from `/professor/alunos` and `/professor/dashboard-consolidado`.

Database schema/RLS/seed data live in [web/supabase/migrations/](web/supabase/migrations/) — run them against a Supabase project (SQL editor or `supabase db push`) in file order (`0001` → `0013`) before first use.

## Architecture (web/)

**Next.js 16 App Router**, TypeScript, Tailwind for the base reset + a hand-written design system in [app/globals.css](web/app/globals.css) (ported from an old static mockup — same CSS variables/class names: `.card`, `.sidebar`, `.likert-btn`, `.score-badge`, etc). Next 16 renamed `middleware.ts` to **`proxy.ts`** (exported function is `proxy`, not `middleware`) — [web/proxy.ts](web/proxy.ts) refreshes the Supabase session cookie and gates unauthenticated access to everything except `/login`, `/auth/*`, `/sobre`.

**Auth & roles.** Supabase Auth (Google provider) for both roles. The login screen ([app/login/page.tsx](web/app/login/page.tsx)) has the aluno/professor tabs the role is picked *before* the OAuth redirect (not after), because the requested Google scopes differ: students get plain `openid email profile`; teachers additionally get Classroom read scopes + `classroom.courseworkmaterials`, requested with `access_type=offline&prompt=consent` to obtain a refresh token. [app/auth/callback/route.ts](web/app/auth/callback/route.ts) exchanges the code, upserts `profiles` (role is set only on first login — later logins keep the saved role regardless of which tab was clicked; **the professor role is only granted to e-mails allowed by `PROFESSOR_EMAILS`/`PROFESSOR_EMAIL_DOMAINS`** ([lib/professorAccess.ts](web/lib/professorAccess.ts)) — a denied request lands on `/aluno/perfil?erro=professor_nao_autorizado`, and existing professors keep their role. `profiles` has no insert/update policies for `authenticated` since `20261210000001_lock_profile_writes.sql`: every profile write goes through the admin client), and for teachers stores `provider_refresh_token` in `google_tokens` (a service-role-only table, no RLS policies for `anon`/`authenticated`).

**Roster sync (`course_roster`).** A student's `profiles.id` must equal their `auth.users.id`, which doesn't exist until they log in once — so a teacher-synced Classroom roster can't create real `enrollments` rows up front. [app/actions/professor.ts](web/app/actions/professor.ts) `syncCourse` stages the roster in `course_roster` (course_id/email/name/google_user_id, no FK to auth) and immediately reconciles against any `profiles` that already exist by email; the auth callback does the same reconciliation on every new student login. Read both together when touching roster/enrollment logic.

**MSLQ scoring** lives in [lib/mslq.ts](web/lib/mslq.ts): construct definitions (icons/help text, ported from the old Streamlit `help_*` strings) and `scoreConstructs()`, which averages answers per construct and **inverts reverse-keyed items** (`q35`, `q36`, `q41` — flagged via `mslq_questions.reversa`, computed as `8 - valor` on the 1–7 scale). This is a deliberate correction versus the original Streamlit app, which averaged those items raw without inverting them — see the comment in [0003_seed_mslq_questions.sql](web/supabase/migrations/0003_seed_mslq_questions.sql) if exact parity with old Streamlit numbers is ever needed instead.

**One "aplicação" = one full MSLQ submission**, not a daily check-in — a student can submit multiple over time (`mslq_applications` + `mslq_answers`). [components/ApplicationsComparison.tsx](web/components/ApplicationsComparison.tsx) is the piece that matters most for the research: for each pair of consecutive applications it shows which recommendations were sent in between and whether the targeted construct moved in the right direction (accounting for the inverted Ansiedade construct). It's used both in the student's own histórico and in the teacher's per-student view — keep it accepting plain `{ application, scores }[]` rather than fetching its own student list, so it stays reusable both places.

**Recommendations are dual-written**: `sendRecommendation` in [app/actions/professor.ts](web/app/actions/professor.ts) inserts into `recommendations` *and* calls the Classroom API (`createCourseWorkMaterial` in [lib/google/classroom.ts](web/lib/google/classroom.ts)) to publish the same content as a `courseWorkMaterial`, storing the returned id back on the row. If the Classroom call fails, the in-app row is kept (the action returns a warning, not a hard failure) — publishing to Classroom is best-effort, not a transaction with the DB write. Recommendation templates come from `recommendation_templates`/`recommendation_template_constructs` (seeded from the old Streamlit `datasets/dicas.csv`, remapped in [0008_construct_model_autorregulacao.sql](web/supabase/migrations/0008_construct_model_autorregulacao.sql) from the 13 old MSLQ constructs to the 6 current ones — all 6 have at least one template now, unlike the old MSLQ "Pensamento Crítico" gap).

**Turma ativa do aluno, também trocável.** Um aluno pode estar matriculado em várias turmas do Classroom, então `getActiveCourseForStudent()` em [lib/studentData.ts](web/lib/studentData.ts) espelha o mecanismo do professor: matrícula mais recente por padrão, cookie `active_student_course_id` quando ele escolhe outra no `<select>` da barra lateral (`switchActiveStudentCourse` em [app/actions/aluno.ts](web/app/actions/aluno.ts)). [CourseSwitcher.tsx](web/components/CourseSwitcher.tsx) recebe a action por prop e serve aos dois papéis. Dependem da turma ativa: `course_id` da aplicação e da meta, a rodada aberta, o `limite` de referência e a média dos colegas. **Não** dependem: a caixa de sugestões (é um inbox — mostra todas as turmas, com etiqueta da turma quando há mais de uma) e o histórico de aplicações (é a trajetória do aluno, não de uma turma). Antes disso o app resolvia a turma do aluno com `.limit(1)` sem `order`, ou seja, uma turma arbitrária.

**Active course per teacher, switchable.** `getActiveCourse()` in [lib/professorData.ts](web/lib/professorData.ts) defaults to the teacher's most-recently-synced course, but honors an `active_course_id` cookie when it points at one of their own courses. `switchActiveCourse` in [app/actions/professor.ts](web/app/actions/professor.ts) sets that cookie; [components/CourseSwitcher.tsx](web/components/CourseSwitcher.tsx) renders a `<select>` in the sidebar (only shown when the teacher has 2+ synced courses, via `listCoursesForTeacher()`) that submits it on change. Every professor page keeps calling plain `getActiveCourse(profile.id)` — the cookie lookup is internal, so no call site needed to change.

**RLS** ([0002_rls.sql](web/supabase/migrations/0002_rls.sql)) is enforced through `SECURITY DEFINER` helper functions (`is_teacher_of_course`, `is_enrolled`, `is_teacher_of_student`) rather than inline joins in every policy, specifically to avoid recursive policy evaluation between `courses` and `enrollments`. `google_tokens` and `course_roster` writes have no RLS policies at all for `anon`/`authenticated` — they're only ever touched via `lib/supabase/admin.ts` (service-role client, `server-only`, never importable from a Client Component).

**Supabase client split:** [lib/supabase/client.ts](web/lib/supabase/client.ts) (browser), [server.ts](web/lib/supabase/server.ts) (Server Components/Actions, cookie-bound, respects RLS), [admin.ts](web/lib/supabase/admin.ts) (service role, bypasses RLS, `server-only`). `lib/supabase/types.ts` hand-writes the `Database` type — **must use `type`, not `interface`**, for every row shape (interfaces don't structurally satisfy the `Record<string, unknown>` constraint `SupabaseClient<Database>` needs internally; using `interface` silently collapses every `Row`/`Insert`/`Update` to `never` with no error until you use the client). Regenerate with `supabase gen types typescript` once a live project exists, instead of hand-maintaining this if it drifts.

**Navegação.** Os menus ficam em `app/professor/layout.tsx` e `app/aluno/layout.tsx`. Telas irmãs não viram itens soltos no menu: um item só (com `match` para as rotas extras, ver [SidebarNav.tsx](web/components/SidebarNav.tsx)) e abas no topo do conteúdo via `tabGroups` → [SectionTabs.tsx](web/components/SectionTabs.tsx), renderizado pelo `AppShell`. Grupos atuais: professor *Coleta* (rodadas + importar) e *Configurações* (geral + turmas do Classroom); aluno *Plano de estudo* (sessão + metas + desafios) e cada instrumento (responder + histórico), todos ligados ao hub `/aluno/questionarios`. O título `<h2>` de cada tela deve repetir o rótulo do menu/aba.

### Route map

| Route | Who | Purpose |
|---|---|---|
| `/login` | — | Google OAuth, role tabs |
| `/sobre` | — | Página pública (sem login): o que é o sistema, ciclo de aplicação→recomendação→reaplicação, os 6 construtos (lidos de `ALL_CONSTRUCTS`), dados/privacidade e a pesquisa. Linkada a partir de `/login` |
| `/auth/callback` | — | OAuth code exchange, profile/role/token upsert, roster reconciliation |
| `/aluno/questionarios` | aluno | Hub: cada instrumento com status, “Responder” e “Ver resultado” |
| `/aluno/questionario` | aluno | Fill the 44-item MSLQ |
| `/aluno` | aluno | Minha Semana, agenda, lembretes e revisão com IA |
| `/aluno/sessao`, `/aluno/sessao/[id]` | aluno | Preparar e concluir uma sessão guiada |
| `/aluno/desafios` | aluno | Microexperimentos personalizados por construto |
| `/aluno/sala-de-aula` | aluno | Dashboard individual de atividades, entregas, atrasos, avisos e nota por entrega |
| `/aluno/historico` | aluno | Radar + evolution charts, `ApplicationsComparison`, past applications |
| `/aluno/sugestoes` | aluno | Recommendation inbox (marks read on view) |
| `/professor/turma` | professor | Sync a Google Classroom course + roster |
| `/professor/dashboard` | professor | Visão geral: KPIs, lista única “Quem precisa de atenção” (`AttentionList`, com atalho Recomendar), resumo antes × depois, radar |
| `/professor/alunos`, `/professor/alunos/[id]` | professor | Full roster table / one student's detail (mirrors the aluno histórico view) |
| `/professor/enviar-sugestao` | professor | Compose a recommendation from a template or free text |
| `/aluno/metas` | aluno | Criar metas de estudo e registrar check-ins de aderência |
| `/professor/rodadas` | professor | Abrir/fechar rodada de aplicação, ver quem já respondeu |
| `/aluno/perfil`, `/professor/configuracoes` | ambos | Trocar o próprio papel aluno ↔ professor |

## Legacy Streamlit app (removed)

The original Streamlit app (`1_Principal.py`, `pages/`, `google/`, `datasets/`, `main.ipynb`, `.devcontainer/`) was deleted from the working tree. To look at it, check out the tag `antes-da-remocao`. It read MSLQ and Big Five responses from two Google Sheets and computed construct scores positionally; `datasets/mslq.csv` and `datasets/dicas.csv` are the source data seeded in `web/supabase/migrations/0003`/`0004`.
