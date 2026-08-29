# NeoAVA-ARA — Documentação

Sistema de recomendação com foco em **Autorregulação da Aprendizagem** para disciplinas que usam o Google Classroom. O app aplica o questionário MSLQ (pré/pós-teste), identifica os construtos abaixo do limite da turma e entrega recomendações de estratégias de estudo — pelo próprio app e/ou publicadas no Classroom — medindo depois se fizeram diferença.

> O código ativo está em [`web/`](../web). Todo o resto na raiz do repositório é o protótipo legado em Streamlit, mantido apenas como referência.

## Índice

| Documento | Conteúdo |
| --- | --- |
| [Visão geral e arquitetura](arquitetura.md) | Stack, estrutura de pastas, modelo de dados, segurança (RLS), integrações |
| [Funcionalidades](funcionalidades.md) | Catálogo completo por papel (professor/aluno), incluindo recomendação sob demanda, alertas, relatório PDF |
| [Operação](operacao.md) | Setup local, variáveis de ambiente, migrations, deploy na Vercel, cron e configuração do chatbot |

## Em uma imagem

```
Aluno ── responde MSLQ (pré/pós) ──► Supabase (Postgres + RLS)
                                        │
Professor ◄── dashboards/alertas ───────┤
        │                               │
        └── envia recomendação ──► app + Google Classroom API
                                        │
Aluno ── avalia a recomendação / cria metas ────┘
                                        │
Cron semanal (Vercel) ── recomendação automática p/ quem está abaixo do limite
Chatbot (Groq/OpenRouter) ── conversa com base no perfil real do aluno
```

## Fluxo de pesquisa em 5 passos

1. **Consentimento** — antes de qualquer coleta, o aluno aceita o TCLE versionado (`consents`, tela bloqueante).
2. **Pré-teste** — professor abre a *rodada* pré; alunos respondem o MSLQ (34 itens, escala 1–7).
3. **Intervenção** — professor envia recomendações personalizadas (ou o cron envia recomendações automáticas semanais) mirando o construto mais baixo de cada aluno.
4. **Acompanhamento** — aluno transforma recomendações em metas com check-ins; professor acompanha dashboards, alertas de queda e interação no Classroom.
5. **Pós-teste e análise** — rodada pós fecha o par pré×pós; o dashboard consolidado calcula t pareado, Wilcoxon, dz de Cohen e correção de Holm por construto.
