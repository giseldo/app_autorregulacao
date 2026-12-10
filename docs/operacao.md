# Operação

## Setup local

```bash
cd web
npm install
cp .env.example .env.local   # preencher (abaixo)
npm run dev                  # http://localhost:3000
```

Comandos de verificação (a CI roda exatamente estes três, nessa ordem, no Node 20):

```bash
npm run lint     # eslint
npm run test     # vitest (lógica pura: lib/mslq.test.ts, lib/stats.test.ts)
npm run build    # build + typecheck — não precisa de env vars nem banco
```

## Variáveis de ambiente (`web/.env.local`)

| Variável | Uso |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | cliente Supabase do browser/servidor |
| `SUPABASE_SERVICE_ROLE_KEY` | `admin.ts` — cron, export, gravações sem RLS |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | **mesmo** OAuth Web Client configurado no painel do Supabase (Auth → Providers → Google). O app troca o refresh token guardado em `google_tokens` por access token a cada chamada ao Classroom, porque o Supabase descarta o `provider_token`. Redirect URI: `https://<projeto>.supabase.co/auth/v1/callback` |
| `GROQ_API_KEY` | só bootstrap do chatbot Groq até existir chave salva (global em `llm_settings` ou pessoal em `user_llm_settings`) |
| `CRON_SECRET` | só na Vercel; injetado automaticamente como `Authorization: Bearer` na rota do cron |
| `PROFESSOR_EMAILS` / `PROFESSOR_EMAIL_DOMAINS` | quem pode receber o papel de professor (e-mails separados por vírgula / domínios inteiros). Sem nenhuma, ninguém novo vira professor; quem já é continua |

## Migrations

Aplicar **em ordem numérica** no projeto Supabase (`SQL Editor`, um arquivo por vez):

```
0001_schema.sql            0008_construct_model_autorregulacao.sql
0002_rls.sql               0009_mslq_applications_sem_login.sql
0003_seed_mslq_questions   0010_recommendation_evaluations.sql
0004_seed_recommendation_templates.sql
                           0011_application_rounds.sql
0005_harden_rls_functions  0012_consents.sql
0006_recommendation_roster_email.sql
                           0013_study_goals.sql
0007_llm_settings.sql      0014_student_tip_request.sql
                           0015_user_llm_settings.sql
                           0016_llm_compat_base_url.sql
                           20260825185328_secure_user_llm_api_keys.sql
                           20260825193841_student_learning_journey.sql
                           20260825195535_harden_student_learning_permissions.sql
```

> A migration `0014_student_tip_request.sql` é obrigatória para o botão "Pedir uma recomendação agora" do aluno: sem ela, a policy de INSERT bloqueia a gravação e o botão devolve erro. A `0015_user_llm_settings.sql` habilita a configuração pessoal de chatbot por conta; a `0016_llm_compat_base_url.sql`, o provedor "OpenAI compatível" com Base URL própria; e `20260825185328_secure_user_llm_api_keys.sql` move as chaves pessoais para o Supabase Vault e restringe seu acesso à camada server-side.

> A migration `20260825193841_student_learning_journey.sql` adiciona agenda das metas, sessões guiadas, desafios, revisões semanais e lembretes. Ela também inclui grants explícitos para o Data API e RLS por estudante.

> A migration `20260825195535_harden_student_learning_permissions.sql` revoga os grants automáticos de projetos antigos e devolve somente `SELECT`/`INSERT`/`UPDATE` necessários; em notificações, o estudante só pode atualizar `read_at`.

## Deploy (Vercel)

1. Importar o repositório apontando **Root Directory = `web`**.
2. Configurar as env vars acima no projeto (a `CRON_SECRET` gera o header do cron).
3. Os crons vêm de `web/vercel.json`: recomendação automática semanal em `/api/cron/auto-tip` e lembretes diários em `/api/cron/student-reminders`.
4. CI (GitHub Actions) roda lint → test → build em todo push/PR para `main`.

## Rotina pós-deploy

- Professor faz login com Google e sincroniza a turma (**Turma**); autorizar os escopos do Classroom quando pedidos. Quem logou antes de um novo escopo existir precisa sair e entrar de novo.
- Definir o limite da turma e abrir as rodadas pré/pós.
- Salvar provedor/modelo/chave do chatbot em **Configurações**.
- Confirmar que `CRON_SECRET` está configurado para a recomendação semanal e os lembretes diários.

## Solução de problemas rápidos

| Sintoma | Causa provável |
| --- | --- |
| Aluno preso na tela do TCLE mesmo após aceitar | Migration `0012` não aplicada; se aplicada, ver console do servidor — a tela agora mostra o erro real |
| Botão "Pedir uma recomendação" devolve erro | Aplicar `0014_student_tip_request.sql` |
| Erro 400 ao abrir perfil de aluno importado | Já tratado (`decodeURIComponent`) — se reaparecer, verificar link gerado com `email:` encodado |
| Cron não envia recomendações | `CRON_SECRET` ausente na Vercel, professor sem refresh token válido (refazer login), ou todos em cooldown |
| Chatbot responde "indisponível" | Nenhuma chave salva em Configurações e `GROQ_API_KEY` vazia |
| Atividades do Classroom aparecem sem os bimestres/tópicos | O professor fez login antes do escopo `classroom.topics.readonly`: sair e entrar de novo como professor. Se ainda faltar, incluir o escopo na tela de consentimento OAuth do Google Cloud |
| Professor novo cai como aluno, com aviso "e-mail não autorizado" | Incluir o e-mail em `PROFESSOR_EMAILS` na Vercel, refazer o deploy e pedir para a pessoa usar "Trocar perfil" |
| "Informe a chave de API de novo" ao salvar o chatbot | Provedor ou Base URL mudou: a chave salva só vale para o endereço em que foi cadastrada |
