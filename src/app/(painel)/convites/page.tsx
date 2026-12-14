import { redirect } from "next/navigation";
import { pode } from "@/acesso/pode";
import { dataHoraBr, Lista, Pagina, Secao } from "@/componentes/ui";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { GerarConvite } from "./GerarConvite";
import { LinkCadastro } from "./LinkCadastro";

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

export default async function Convites() {
  const { nome, ator, igrejaId } = await exigirSessao();
  if (!pode(ator, "permissoes:gerenciar")) redirect("/");

  const celulas = await db.celula.findMany({ where: { igrejaId }, orderBy: { nome: "asc" }, include: { _count: { select: { membros: true } } } });
  const convites = await db.conviteLider.findMany({ where: { igrejaId }, orderBy: { expiraEm: "desc" }, take: 10 });
  const agora = new Date();

  return (
    <Pagina>
      <h1 className="text-2xl font-bold">Convidar líder</h1>
      <p className="-mt-3 text-sm text-suave">O líder cria a própria conta e a célula pelo link. Depois informa o endereço da célula.</p>
      <GerarConvite />

      <Secao titulo="Cadastro de membros">
        <LinkCadastro link={`${(process.env.BETTER_AUTH_URL ?? "").replace(/\/+$/, "")}/cadastro`} />
      </Secao>

      <Secao titulo="Células" contador={celulas.length}>
        <Lista
          vazio="Nenhuma célula ainda. Convide o primeiro líder."
          itens={celulas.map((c) => ({
            chave: c.id,
            href: `/celulas/${c.id}`,
            principal: c.nome,
            secundario: `${c.liderNome} · ${DIAS[c.diaSemana]} ${c.horario}${c.cep ? "" : " · sem endereço"}`,
            destaque: `${c._count.membros} membro(s)`,
          }))}
        />
      </Secao>

      <Secao titulo="Convites recentes">
        <Lista
          vazio="Nenhum convite gerado."
          itens={convites.map((c) => ({
            chave: c.id,
            principal: c.usadoEm ? "Usado" : c.expiraEm <= agora ? "Expirado" : "Aguardando cadastro",
            secundario: c.usadoEm ? `em ${dataHoraBr(c.usadoEm)}` : `vale até ${dataHoraBr(c.expiraEm)}`,
          }))}
        />
      </Secao>
    </Pagina>
  );
}
