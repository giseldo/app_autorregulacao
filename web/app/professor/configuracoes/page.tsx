import { requireProfile } from "@/lib/auth";
import { getActiveCourse } from "@/lib/professorData";
import { getLlmSettingsPublic, getMyLlmSettingsPublic } from "@/lib/llm";
import { LlmSettingsForm } from "@/components/LlmSettingsForm";
import { AutoTipTestButton } from "@/components/AutoTipTestButton";
import { AutoTipRunButton } from "@/components/AutoTipRunButton";
import { RoleSwitcher } from "@/components/RoleSwitcher";

const ROTULO_FONTE: Record<string, string> = {
  pessoal: "🔑 usando SUA configuração pessoal",
  global: "🌐 usando o padrão do app",
  bootstrap: "⚠️ sem chave salva — bootstrap via GROQ_API_KEY (ou indisponível)",
};

export default async function ConfiguracoesPage() {
  const { profile } = await requireProfile("professor");
  const course = await getActiveCourse(profile.id);
  const [llmSettings, minha] = await Promise.all([
    getLlmSettingsPublic(),
    getMyLlmSettingsPublic(profile.id),
  ]);

  return (
    <>
      <div className="page-header">
        <h2>Configurações ⚙️</h2>
        <p>Perfil, chatbot de apoio e recomendações automáticas.</p>
      </div>

      <div className="card mb-4">
        <div className="card-header">
          <h3>Tipo de perfil</h3>
        </div>
        <div className="card-body">
          <RoleSwitcher role="professor" />
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header">
          <h3>Meu chatbot (só para esta conta)</h3>
          <span className="text-xs text-muted">{ROTULO_FONTE[minha.source]}</span>
        </div>
        <div className="card-body">
          <p className="text-sm mb-3">
            Configure um provedor/modelo/chave <strong>para você</strong>: passa a valer para o seu chat 💬 e para
            as recomendações de meta geradas com IA nas suas contas, sem mexer nos outros usuários. Se você não
            configurar nada (ou remover), vale o padrão do app abaixo.
          </p>
          {minha.temPessoal && (
            <p className="text-xs text-muted mb-3">
              Configuração pessoal salva: <strong>{minha.provider}</strong> · modelo{" "}
              <strong>{minha.model || "—"}</strong>
              {minha.hasApiKey ? " · chave configurada" : " · sem chave própria (cai no padrão)"}
            </p>
          )}
          <LlmSettingsForm
            variante="pessoal"
            initialProvider={minha.provider}
            initialModel={minha.model}
            hasApiKey={minha.hasApiKey}
            initialBaseUrl={minha.baseUrl}
          />
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header">
          <h3>Padrão do app (todas as contas)</h3>
        </div>
        <div className="card-body">
          <p className="text-sm mb-3">
            É o que vale para quem <strong>não</strong> tem configuração pessoal — inclusive os alunos. Mudar aqui
            afeta todo mundo que não fez override; a configuração pessoal de cada conta sempre vence.
          </p>
          <LlmSettingsForm
            variante="global"
            initialProvider={llmSettings.provider}
            initialModel={llmSettings.model}
            hasApiKey={llmSettings.hasApiKey}
            initialBaseUrl={llmSettings.baseUrl}
          />
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header">
          <h3>Recomendações automáticas 🤖</h3>
        </div>
        <div className="card-body">
          <p className="text-sm mb-3">
            Toda segunda-feira às 8h (cron da Vercel, ver <code>vercel.json</code>) o app olha a aplicação mais
            recente de cada aluno de cada turma, acha o construto mais abaixo do limite configurado e envia o
            template de recomendação correspondente — gravado em <code>recommendations</code> com{" "}
            <code>auto = true</code> e publicado no Classroom, igual a uma recomendação manual. Um aluno não recebe
            duas recomendações automáticas para o mesmo construto em menos de 7 dias, mesmo que o cron rode de novo antes
            disso.
          </p>
          {course ? (
            <>
              <p className="text-xs text-muted mb-3">
                Roda para a turma ativa <strong>{course.name}</strong> — um aluno por construto abaixo do limite,
                sem repetir quem já recebeu recomendação do mesmo construto nos últimos 7 dias.
              </p>
              <AutoTipRunButton />
            </>
          ) : (
            <p className="text-sm text-muted">Sincronize uma turma em Turma antes de rodar.</p>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3>Testar publicação no Classroom</h3>
        </div>
        <div className="card-body">
          <p className="text-sm mb-3">
            Envia uma mensagem fixa de exemplo para toda a turma, só para validar que o app consegue publicar no
            Google Classroom (mesmo mecanismo acima, sem a lógica de construto por aluno).
          </p>
          {course ? (
            <AutoTipTestButton />
          ) : (
            <p className="text-sm text-muted">Sincronize uma turma em Turma antes de testar.</p>
          )}
        </div>
      </div>
    </>
  );
}
