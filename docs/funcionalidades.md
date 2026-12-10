# Funcionalidades

Organizadas por papel. Tudo o que o aluno vê depende do aceite do TCLE; tudo que o professor vê depende de turma sincronizada.

## Professor

### Rotina básica
- **Sincronizar turma** (`/professor/turma`) — importa turmas e alunos do Google Classroom; define o limite de escore da turma (1–7). Também dá acesso ao relatório imprimível.
- **Abrir rodada pré/pós** (`/professor/rodadas`) — janelas de coleta com prazo; a resposta do aluno dentro da janela nasce marcada com a rodada.
- **Enviar sugestão** (`/professor/enviar-sugestao`) — recomendação manual para um aluno (ou turma inteira), publicada no app e, quando possível, no Classroom.
- **Recomendação automática** — botão "rodar agora" e cron semanal (segunda, 08:00) mirando o construto mais abaixo de cada aluno, com cooldown de 7 dias.

### Monitoramento
- **Dashboard** (`/professor/dashboard`) — médias da turma, radar por construto, evolução longitudinal da turma (média por construto a cada dia de aplicação), comparação pré×pós.
- **Sinais de atenção** 🚨 — alertas automáticos: queda de escore geral maior que 0,5 ponto entre as duas últimas aplicações de um aluno e histórico de 2+ metas abandonadas. Cada alerta linka o perfil do aluno.
- **Alunos** (`/professor/alunos`, detalhe em `/professor/alunos/[id]`) — evolução individual por construto, radar do perfil atual, metas com aderência e sugestões enviadas. Alunos importados por planilha aparecem como `email:…` até logarem.
- **Interação** (`/professor/dashboard-interacao`) — atividades, entregas, atrasos e notas direto do Classroom + correlação de Pearson entre cada construto do MSLQ e métricas de engajamento (taxa de entrega, atrasos, nota média).
- **Consolidado** (`/professor/dashboard-consolidado`) — pares pré×pós com t pareado, Wilcoxon, dz de Cohen e correção de Holm; recomendação automática × recomendação escrita (Welch); eficácia por tipo de recomendação (agrupada pelo construto alvo); confiabilidade α do instrumento; export XLSX/CSV anônimo.
- **Relatório PDF** (`/professor/turma/relatorio`) — versão de impressão com identificação da turma, resumo, situação por aluno, médias por construto, α e avaliação das recomendações. O navegador ("Salvar como PDF" na janela de impressão) faz a conversão.

### Configuração
- **Meu chatbot** (`/professor/configuracoes` e `/aluno/perfil`) — qualquer conta pode definir provedor/modelo/chave **pessoais**, que vencem o padrão do app; a chave é associada ao perfil e criptografada no Supabase Vault, nunca volta ao navegador e não precisa ser informada novamente. Há botão para voltar ao padrão.
- **Catálogo de modelos** — depois de informar ou salvar a chave, o formulário consulta os modelos disponíveis diretamente no provedor. O botão muda para **Atualizar modelos** após a primeira carga; o identificador também pode ser digitado manualmente.
- **Padrão do app** (`/professor/configuracoes`) — provedor global na tabela `llm_settings`; a env `GROQ_API_KEY` é só bootstrap. Precedência: pessoal → global → bootstrap.
- **Provedores suportados** (todos via protocolo OpenAI de chat/completions): Groq, DeepSeek, OpenRouter, xAI (Grok), Mistral e **OpenAI compatível** — endpoint próprio informando a Base URL completa (Ollama, vLLM, LM Studio, gateways; coluna `base_url`, migration 0016).

## Aluno

### Rotina básica
- **Termo de consentimento** — tela bloqueante versionada antes do primeiro questionário; o aceite é revalidado no servidor no envio.
- **Questionário** (`/aluno/questionario`) — MSLQ completo; mostra a rodada aberta e avisa se ele já respondeu.
- **Histórico** (`/aluno/historico`) — todas as aplicações com escores por construto.
- **Perfil** (`/aluno/perfil`) — radar do perfil atual e data/hora do último aceite do termo.

### Apoio contínuo
- **Recomendações recebidas** (`/aluno/sugestoes`) — caixa de entrada das recomendações, com avaliação (4 itens 1–7) de cada uma.
- **💡 Pedir uma recomendação agora** — recomendação sob demanda: o servidor escolhe o modelo do construto mais abaixo do limite no questionário mais recente e grava na hora na caixa de entrada (cooldown de 3 dias por construto; se o perfil está todo acima do limite, o app celebra em vez de inventar uma recomendação).
- **Minhas Metas** (`/aluno/metas`) — cria metas (com prazo, construto e vínculo com uma recomendação), registra check-ins ✅/❌ com comentário e encerra como concluída ou abandonada.
  - **✨ Sugerir meta para mim** — o LLM propõe uma meta pequena e verificável usando o contexto real do aluno (escores, construtos baixos, sugestões recebidas); a sugestão preenche o formulário e o aluno decide.
- **Minha Semana** (`/aluno`) — cruza rodada aberta, recomendações não lidas, metas, agenda, sessões, desafios e revisão para destacar um único “próximo passo”. Também mostra minutos estudados, aderência e lembretes internos.
- **Meu Google Sala de Aula** (`/aluno/sala-de-aula`) — dashboard individual com atividades concluídas, pendentes e atrasadas, avisos visíveis e notas já lançadas. Calcula um indicador de entregas de 0 a 10 pela fórmula `entregues ÷ atribuídas × 10`; ele não substitui a nota oficial da disciplina.
- **Planejador semanal** — cada meta pode definir dias, horário, duração, local, lembrete e um plano “se–então” para enfrentar distrações. A agenda aparece em “Minha Semana”.
- **Sessão de estudo guiada** (`/aluno/sessao`) — intenção e duração antes de começar, cronômetro e fechamento com recuperação sem consulta, aprendizado, dúvida restante e próximo passo.
- **Desafios por construto** (`/aluno/desafios`) — microexperimentos de sete dias escolhidos pelo construto prioritário ou criados a partir de uma recomendação recebida; o aluno registra uma reflexão ao concluir.
- **Revisão semanal com IA** — usa somente contagens agregadas de metas, check-ins, sessões e desafios para reconhecer padrões e sugerir um ajuste; o estudante completa com sua própria reflexão.
- **Entenda meu perfil** (`/aluno/historico`) — traduz cada escore em ponto forte ou prioridade, mostra tendência e oferece uma ação prática sem tratar o resultado como rótulo.
- **Chatbot** (barra lateral) — conversa com acesso ao contexto real: escores da última aplicação, prioridade de apoio, metas ativas com % de aderência e sugestões ainda não avaliadas.
