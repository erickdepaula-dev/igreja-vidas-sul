import { emailInterno } from "@/acesso/equipe";
import { Pagina, Secao } from "@/componentes/ui";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { telefoneLegivel } from "@/mensagens/whatsapp";
import { MeusDados, TrocarSenha } from "./Formularios";

/** Minha conta: qualquer pessoa logada troca os próprios dados de acesso e a senha. */
export default async function Conta() {
  const { usuarioId } = await exigirSessao();
  const u = await db.usuario.findUniqueOrThrow({ where: { id: usuarioId } });
  return (
    <Pagina largura="3xl">
      <h1 className="text-2xl font-bold">Minha conta</h1>
      <Secao titulo="Meus dados">
        <MeusDados nome={u.nome} usuario={u.usuario ?? ""} telefone={u.telefone ? telefoneLegivel(u.telefone) : ""} email={emailInterno(u.email) ? "" : u.email} />
      </Secao>
      <Secao titulo="Senha">
        <TrocarSenha />
      </Secao>
    </Pagina>
  );
}
