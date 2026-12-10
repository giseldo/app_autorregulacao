import { requireProfile } from "@/lib/auth";
import { RoleSwitcher } from "@/components/RoleSwitcher";
import { consentedAt, TCLE_TEXTO, TCLE_VERSAO } from "@/lib/consent";
import { getMyLlmSettingsPublic } from "@/lib/llm";
import { LlmSettingsForm } from "@/components/LlmSettingsForm";

const ROTULO_FONTE: Record<string, string> = {
  pessoal: "🔑 usando SUA configuração pessoal",
  global: "🌐 usando o padrão do app",
  bootstrap: "⚠️ sem chave salva — bootstrap via GROQ_API_KEY (ou indisponível)",
};

export default async function AlunoPerfilPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  const { profile } = await requireProfile("aluno");
  const { erro } = await searchParams;
  const [aceiteEm, minha] = await Promise.all([consentedAt(profile.id), getMyLlmSettingsPublic(profile.id)]);

  return (
    <>
      <div className="page-header">
        <h2>Meu Perfil ⚙️</h2>
        <p>Seus dados de acesso e o tipo de perfil que você usa no app.</p>
      </div>

      <div className="card mb-4">
        <div className="card-header">
          <h3>Conta</h3>
        </div>
        <div className="card-body">
          <p className="text-sm">
            <strong>{profile.name}</strong>
          </p>
          <p className="text-sm text-muted">{profile.email}</p>
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header">
          <h3>Tipo de perfil</h3>
        </div>
        <div className="card-body">
          {erro === "professor_nao_autorizado" && (
            <div className="alert alert-warning mb-3">
              <span>🔒</span>
              <div>
                <strong>Seu e-mail ainda não está autorizado como professor(a).</strong> Você continua usando o app
                como aluno(a). Peça ao responsável pela plataforma para incluir o seu e-mail na lista de professores.
              </div>
            </div>
          )}
          <RoleSwitcher role="aluno" />
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header">
          <h3>Meu chatbot (só para esta conta)</h3>
          <span className="text-xs text-muted">{ROTULO_FONTE[minha.source]}</span>
        </div>
        <div className="card-body">
          <p className="text-sm mb-3">
            O chat 💬 normalmente usa o provedor configurado pelo professor. Se você preferir, configure aqui a
            sua própria combinação de provedor/modelo/chave — ela vale só para você. Opcional: sem isso o padrão
            do app continua funcionando.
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

      <div className="card">
        <div className="card-header">
          <h3>{TCLE_TEXTO.titulo}</h3>
          <span className="text-xs text-muted">versão {TCLE_VERSAO}</span>
        </div>
        <div className="card-body">
          {aceiteEm ? (
            <div className="alert alert-success mb-3">
              <span>✅</span>
              <div>
                Você aceitou este termo em{" "}
                {new Date(aceiteEm).toLocaleDateString("pt-BR", {
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                })}
                .
              </div>
            </div>
          ) : (
            <div className="alert alert-warning mb-3">
              <span>📄</span>
              <div>
                Você ainda não aceitou o termo. Ele aparece quando você abre{" "}
                <strong>Responder Questionário</strong>.
              </div>
            </div>
          )}
          {TCLE_TEXTO.paragrafos.map((par, i) => (
            <p className="text-sm mb-3" key={i}>
              {par}
            </p>
          ))}
          <p className="text-xs text-muted">
            Para retirar seu consentimento e pedir a exclusão dos seus dados da pesquisa, fale com o professor
            responsável pela disciplina.
          </p>
        </div>
      </div>
    </>
  );
}
