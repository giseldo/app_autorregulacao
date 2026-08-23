import { requireProfile } from "@/lib/auth";
import { RoleSwitcher } from "@/components/RoleSwitcher";

export default async function AlunoPerfilPage() {
  const { profile } = await requireProfile("aluno");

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

      <div className="card">
        <div className="card-header">
          <h3>Tipo de perfil</h3>
        </div>
        <div className="card-body">
          <RoleSwitcher role="aluno" />
        </div>
      </div>
    </>
  );
}
