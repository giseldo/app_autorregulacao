import LoginCard from "@/components/LoginCard";
import { ALL_CONSTRUCTS } from "@/lib/mslq";

const STEPS = [
  {
    n: "1",
    title: "Sincronize a turma",
    text: "O professor entra com o Google e importa uma turma do Google Classroom — alunos e e-mails vêm junto, sem cadastro manual.",
  },
  {
    n: "2",
    title: "O aluno responde",
    text: "Um questionário de autorregulação em escala de 1 a 7. Ao final, o aluno já vê o próprio perfil nos 6 construtos.",
  },
  {
    n: "3",
    title: "Recomendação certa, na hora certa",
    text: "O sistema aponta os construtos abaixo do limite definido para a turma e sugere a recomendação correspondente, publicada no Classroom.",
  },
  {
    n: "4",
    title: "Reaplique e compare",
    text: "Uma nova aplicação mostra, construto a construto, se o que foi recomendado no intervalo teve efeito.",
  },
];

const FEATURES = [
  {
    icon: "🔗",
    title: "Integração com Google Classroom",
    text: "Turmas e alunos sincronizados direto do Classroom. As recomendações são publicadas como material da turma, no lugar onde o aluno já estuda.",
  },
  {
    icon: "📊",
    title: "Dashboard da turma",
    text: "Indicadores gerais, radar dos construtos e lista de alunos em risco — quem está abaixo do limite e em qual dimensão.",
  },
  {
    icon: "📈",
    title: "Comparação pré × pós",
    text: "Para cada par de aplicações consecutivas, o app mostra as recomendações enviadas no intervalo e se o construto alvo se moveu na direção esperada.",
  },
  {
    icon: "✉️",
    title: "Recomendações automáticas semanais",
    text: "Toda semana o sistema identifica o construto mais baixo de cada aluno e envia a recomendação correspondente, sem repeti-la por 7 dias.",
  },
  {
    icon: "💬",
    title: "Assistente de autorregulação",
    text: "Um chatbot disponível para alunos e professores, com respostas orientadas aos construtos do instrumento e ao papel de quem pergunta.",
  },
  {
    icon: "⭐",
    title: "Avaliação das recomendações",
    text: "O aluno avalia cada recomendação recebida. O retorno alimenta a pesquisa e ajuda o professor a saber o que realmente funciona.",
  },
  {
    icon: "📥",
    title: "Exportação em planilha",
    text: "Um arquivo .xlsx com os escores por aluno e construto, médias pré/pós e as avaliações — pronto para análise estatística.",
  },
  {
    icon: "🎓",
    title: "Múltiplas turmas",
    text: "O professor sincroniza quantas turmas quiser e alterna entre elas a qualquer momento, sem perder o histórico de nenhuma.",
  },
];

const AUDIENCE = [
  {
    tag: "Para o aluno",
    icon: "👤",
    items: [
      "Responder o questionário quantas vezes o professor aplicar",
      "Radar com o perfil atual e gráfico de evolução entre aplicações",
      "Caixa com as recomendações recebidas do professor",
      "Espaço para avaliar se cada recomendação ajudou de verdade",
    ],
  },
  {
    tag: "Para o professor",
    icon: "🎓",
    items: [
      "Sincronizar turmas e acompanhar a lista completa de alunos",
      "Ver o detalhe de cada aluno, com o mesmo histórico que ele vê",
      "Enviar recomendações por modelo pronto ou texto livre",
      "Dashboard consolidado e exportação dos dados da turma",
    ],
  },
];

const FAQ = [
  {
    q: "Preciso cadastrar os alunos um a um?",
    a: "Não. A turma é importada do Google Classroom e a lista de alunos vem junto. Cada aluno é reconhecido pelo e-mail assim que faz o primeiro login.",
  },
  {
    q: "Quanto tempo leva para responder o questionário?",
    a: "Cerca de 10 minutos. São itens curtos, respondidos em uma escala de 1 (discordo totalmente) a 7 (concordo totalmente).",
  },
  {
    q: "O professor vê as respostas item a item?",
    a: "O professor acompanha os escores por construto e o histórico de aplicações de cada aluno da sua turma — é o que orienta a recomendação enviada.",
  },
  {
    q: "Quantas vezes o questionário pode ser aplicado?",
    a: "Quantas forem necessárias. Cada envio completo é uma aplicação, e é justamente a comparação entre aplicações que revela o efeito das recomendações.",
  },
];

export default function LoginPage() {
  return (
    <div className="lp" id="top">
      <header className="lp-topbar">
        <div className="lp-container lp-topbar-inner">
          <a className="lp-brand" href="#top">
            <span className="lp-brand-mark">📚</span>
            <span className="lp-brand-text">
              NeoAVA<span>-ARA</span>
            </span>
          </a>
          <nav className="lp-nav">
            <a href="#como-funciona">Como funciona</a>
            <a href="#construtos">Construtos</a>
            <a href="#recursos">Recursos</a>
            <a href="#pesquisa">Pesquisa</a>
          </nav>
          <a className="btn btn-primary btn-sm lp-topbar-cta" href="#entrar">
            Entrar
          </a>
        </div>
      </header>

      {/* ─── HERO ─── */}
      <section className="lp-hero">
        <div className="lp-container lp-hero-grid">
          <div className="lp-hero-copy">
            <span className="lp-pill">
              <span className="lp-dot" /> Integrado ao Google Classroom
            </span>
            <h1>
              Autorregulação da aprendizagem que <em>vira ação</em> na sua turma.
            </h1>
            <p>
              O NeoAVA-ARA mede como cada aluno planeja, monitora e sustenta o
              próprio estudo, transforma esse diagnóstico em recomendações
              direcionadas e mostra, na reaplicação, o que de fato mudou.
            </p>
            <div className="lp-hero-actions">
              <a className="btn btn-primary lp-btn-lg" href="#entrar">
                Entrar com Google
              </a>
              <a className="btn lp-btn-ghost lp-btn-lg" href="#como-funciona">
                Ver como funciona
              </a>
            </div>
            <ul className="lp-hero-facts">
              <li>
                <strong>6</strong>
                <span>construtos avaliados</span>
              </li>
              <li>
                <strong>1–7</strong>
                <span>escala de resposta</span>
              </li>
              <li>
                <strong>~10 min</strong>
                <span>para responder</span>
              </li>
            </ul>
          </div>

          <div className="lp-hero-login">
            <LoginCard />
          </div>
        </div>
      </section>

      {/* ─── COMO FUNCIONA ─── */}
      <section className="lp-section" id="como-funciona">
        <div className="lp-container">
          <div className="lp-section-head">
            <span className="lp-eyebrow">Como funciona</span>
            <h2>Um ciclo de quatro passos, repetido ao longo do semestre</h2>
            <p>
              Diagnóstico, intervenção e verificação: o mesmo ciclo que sustenta
              a pesquisa também organiza o uso do dia a dia.
            </p>
          </div>

          <ol className="lp-steps">
            {STEPS.map((s) => (
              <li className="lp-step" key={s.n}>
                <span className="lp-step-n">{s.n}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ─── CONSTRUTOS ─── */}
      <section className="lp-section lp-section-alt" id="construtos">
        <div className="lp-container">
          <div className="lp-section-head">
            <span className="lp-eyebrow">O que é medido</span>
            <h2>Seis construtos da autorregulação</h2>
            <p>
              Cada resposta alimenta a média de um construto. É essa média que
              define o radar do aluno, a lista de alunos em risco e qual
              recomendação faz sentido enviar.
            </p>
          </div>

          <div className="lp-construct-grid">
            {ALL_CONSTRUCTS.map((c) => (
              <article className="lp-construct" key={c.constructo}>
                <span className="lp-construct-icon" aria-hidden="true">
                  {c.icon}
                </span>
                <h3>{c.label}</h3>
                <p>{c.help}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ─── RECURSOS ─── */}
      <section className="lp-section" id="recursos">
        <div className="lp-container">
          <div className="lp-section-head">
            <span className="lp-eyebrow">Recursos</span>
            <h2>Tudo o que o ciclo precisa, em um só lugar</h2>
            <p>
              Da sincronização da turma à planilha final de análise — sem
              formulário avulso e sem planilha paralela.
            </p>
          </div>

          <div className="lp-feature-grid">
            {FEATURES.map((f) => (
              <article className="lp-feature" key={f.title}>
                <span className="lp-feature-icon" aria-hidden="true">
                  {f.icon}
                </span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ─── PÚBLICOS ─── */}
      <section className="lp-section lp-section-alt">
        <div className="lp-container">
          <div className="lp-section-head">
            <span className="lp-eyebrow">Dois acessos</span>
            <h2>A mesma turma, vista de dois lugares</h2>
          </div>

          <div className="lp-audience-grid">
            {AUDIENCE.map((a) => (
              <article className="lp-audience" key={a.tag}>
                <header>
                  <span aria-hidden="true">{a.icon}</span>
                  <h3>{a.tag}</h3>
                </header>
                <ul>
                  {a.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ─── PESQUISA ─── */}
      <section className="lp-section" id="pesquisa">
        <div className="lp-container lp-research">
          <div className="lp-research-copy">
            <span className="lp-eyebrow">Pesquisa</span>
            <h2>Construído sobre uma tese de doutorado</h2>
            <p>
              O NeoAVA-ARA nasceu da proposta de tese de{" "}
              <strong>Alana Viana Borges Neo</strong>, na UFCG. A pergunta
              central é direta: uma recomendação enviada no momento certo,
              mirando um construto específico, muda o comportamento de estudo do
              aluno?
            </p>
            <p>
              Por isso cada recomendação registra qual construto ela mira e
              quando foi enviada, e cada aplicação do questionário fica guardada
              com data — o efeito é lido no intervalo entre elas, não em uma
              foto isolada.
            </p>
            <div className="lp-research-tags">
              <span>Autorregulação</span>
              <span>Aplicações repetidas</span>
              <span>Dados exportáveis</span>
              <span>Avaliação pelo aluno</span>
            </div>
          </div>

          <aside className="lp-privacy">
            <h3>🔒 Privacidade</h3>
            <ul>
              <li>Login pelo Google — o app nunca vê nem armazena sua senha.</li>
              <li>
                O aluno concede apenas nome e e-mail; nenhum outro dado da conta
                Google é lido.
              </li>
              <li>
                O professor concede leitura do Classroom e permissão para
                publicar materiais na própria turma.
              </li>
              <li>
                Cada professor enxerga somente os alunos das turmas que
                sincronizou.
              </li>
            </ul>
          </aside>
        </div>
      </section>

      {/* ─── FAQ ─── */}
      <section className="lp-section lp-section-alt">
        <div className="lp-container">
          <div className="lp-section-head">
            <span className="lp-eyebrow">Dúvidas</span>
            <h2>Perguntas frequentes</h2>
          </div>
          <div className="lp-faq">
            {FAQ.map((f) => (
              <details className="lp-faq-item" key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ─── CTA FINAL ─── */}
      <section className="lp-cta">
        <div className="lp-container lp-cta-inner">
          <h2>Comece pela sua turma atual</h2>
          <p>
            Entre com a conta Google que você já usa no Classroom. Não há
            cadastro, senha nova nem importação manual de alunos.
          </p>
          <a className="btn lp-btn-lg lp-btn-invert" href="#entrar">
            Entrar com Google
          </a>
        </div>
      </section>

      <footer className="lp-footer">
        <div className="lp-container lp-footer-inner">
          <div className="lp-footer-brand">
            <span className="lp-brand-mark lp-brand-mark-sm">📚</span>
            <div>
              <strong>NeoAVA-ARA</strong>
              <p>Sistema de Autorregulação da Aprendizagem</p>
            </div>
          </div>
          <p className="lp-footer-note">
            Baseado na proposta de tese de Alana Viana Borges Neo · UFCG
          </p>
        </div>
      </footer>
    </div>
  );
}
