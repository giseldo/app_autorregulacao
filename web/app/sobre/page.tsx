import type { Metadata } from "next";
import Link from "next/link";
import { ALL_CONSTRUCTS } from "@/lib/mslq";

export const metadata: Metadata = {
  title: "Sobre | NeoAVA-ARA",
  description:
    "O que é o NeoAVA-ARA, como funciona o ciclo de autorregulação da aprendizagem e quais dados o sistema coleta.",
};

export default function SobrePage() {
  return (
    <div className="sobre-page">
      <div className="sobre-container">
        <header className="sobre-hero">
          <div className="logo-icon">📚</div>
          <h1>NeoAVA-ARA</h1>
          <p>Sistema de Autorregulação da Aprendizagem integrado ao Google Classroom</p>
        </header>

        <div className="card mb-4">
          <div className="card-header">
            <h3>O que é</h3>
          </div>
          <div className="card-body">
            <p className="sobre-text">
              O NeoAVA-ARA acompanha a <strong>autorregulação da aprendizagem</strong> de
              estudantes ao longo de uma disciplina. O aluno responde a um questionário sobre
              como planeja, monitora e ajusta o próprio estudo; o sistema transforma essas
              respostas em um perfil por construto, e o professor usa esse perfil para enviar
              recomendações direcionadas — publicadas também como material no Google Classroom
              da turma.
            </p>
            <p className="sobre-text">
              O aluno enxerga a evolução do próprio perfil entre aplicações; o professor enxerga
              o panorama da turma, quem está em situação de risco e o efeito das recomendações
              já enviadas.
            </p>
          </div>
        </div>

        <div className="card mb-4">
          <div className="card-header">
            <h3>Como funciona o ciclo</h3>
          </div>
          <div className="card-body">
            <ol className="sobre-steps">
              <li>
                <strong>Aplicação do questionário.</strong> O aluno responde aos 34 itens numa
                escala de 1 a 7. Cada aplicação é uma medida completa — não um check-in diário.
              </li>
              <li>
                <strong>Perfil por construto.</strong> As respostas viram uma média por
                construto, exibida em gráfico de radar no histórico do aluno e no painel do
                professor.
              </li>
              <li>
                <strong>Recomendação direcionada.</strong> O professor envia recomendações focadas
                nos construtos com menor pontuação. A mesma recomendação chega ao aluno dentro
                do app e como material no Google Classroom.
              </li>
              <li>
                <strong>Nova aplicação.</strong> Uma reaplicação posterior mostra se o construto
                trabalhado se moveu na direção esperada, comparando cada par de aplicações
                consecutivas com as recomendações enviadas entre elas.
              </li>
            </ol>
          </div>
        </div>

        <div className="card mb-4">
          <div className="card-header">
            <h3>Os {ALL_CONSTRUCTS.length} construtos avaliados</h3>
          </div>
          <div className="card-body">
            <ul className="sobre-constructs">
              {ALL_CONSTRUCTS.map((c) => (
                <li key={c.constructo}>
                  <span className="sobre-construct-icon" aria-hidden="true">
                    {c.icon}
                  </span>
                  <div>
                    <div className="sobre-construct-name">{c.label}</div>
                    <div className="sobre-construct-help">{c.help}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="card mb-4">
          <div className="card-header">
            <h3>Dados e privacidade</h3>
          </div>
          <div className="card-body">
            <p className="sobre-text">
              O acesso é feito com a conta Google. O sistema guarda o nome e o e-mail dessa
              conta, o papel escolhido (aluno ou professor), as respostas do questionário e as
              recomendações trocadas.
            </p>
            <p className="sobre-text">
              O aluno autoriza apenas a identificação básica (<code>openid email profile</code>).
              O professor autoriza, além disso, a leitura das turmas, da lista de alunos e das
              atividades do Google Classroom, e a publicação de materiais na turma — o que
              permite enviar as recomendações pelo próprio Classroom.
            </p>
            <p className="sobre-text">
              As respostas de um aluno são visíveis para ele mesmo e para o professor da turma
              em que está matriculado. Os dados alimentam a pesquisa acadêmica descrita abaixo.
            </p>
          </div>
        </div>

        <div className="card mb-4">
          <div className="card-header">
            <h3>Pesquisa</h3>
          </div>
          <div className="card-body">
            <p className="sobre-text">
              O NeoAVA-ARA dá suporte à pesquisa de doutorado de{" "}
              <strong>Alana Viana Borges Neo</strong> (UFCG), que investiga o efeito de
              recomendações direcionadas sobre a autorregulação da aprendizagem: aplicar o
              instrumento, intervir nos construtos mais frágeis e reaplicar para medir a
              mudança.
            </p>
          </div>
        </div>

        <div className="sobre-footer">
          {/* "/" ja resolve os dois casos: manda quem esta logado para o
              painel do seu papel e quem nao esta para /login. */}
          <Link href="/" className="btn btn-primary">
            Acessar o sistema
          </Link>
          <p className="text-xs text-muted mt-3">
            Baseado na proposta de tese de Alana Neo · UFCG
          </p>
        </div>
      </div>
    </div>
  );
}
