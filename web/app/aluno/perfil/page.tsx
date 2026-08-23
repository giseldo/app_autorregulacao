import { requireProfile } from "@/lib/auth";
import { RoleSwitcher } from "@/components/RoleSwitcher";
import { consentedAt, TCLE_TEXTO, TCLE_VERSAO } from "@/lib/consent";

export default async function AlunoPerfilPage() {
  const { profile } = await requireProfile("aluno");
  const aceiteEm = await consentedAt(profile.id);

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
          <RoleSwitcher role="aluno" />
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
