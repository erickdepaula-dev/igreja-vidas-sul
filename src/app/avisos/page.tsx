import { redirect } from "next/navigation";
import { pode } from "@/acesso/pode";
import { dataHoraBr, Lista, Pagina, Secao } from "@/componentes/ui";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { destinatariosDeAviso, progressoAviso } from "@/pastor/avisos";
import { FormAviso } from "./FormAviso";

export default async function Avisos() {
  const { nome, ator, igrejaId } = await exigirSessao();
  if (!pode(ator, "dashboard:ver")) redirect("/");

  const [destinatarios, recentes] = await Promise.all([
    destinatariosDeAviso(igrejaId, db),
    db.aviso.findMany({ where: { igrejaId }, orderBy: { criadoEm: "desc" }, take: 10 }),
  ]);
  const progresso = await Promise.all(recentes.map((a) => progressoAviso(a.id, db)));

  return (
    <Pagina subtitulo={`${nome} · Avisos`}>
      <h1 className="text-2xl font-bold">Aviso para a igreja</h1>
      <FormAviso destinatarios={destinatarios} />
      <Secao titulo="Avisos recentes">
        <Lista
          vazio="Nenhum aviso enviado ainda."
          itens={recentes.map((a, i) => {
            const p = progresso[i] ?? { total: 0, enviados: 0, falharam: 0, pendentes: 0 };
            return {
              chave: a.id,
              principal: a.texto,
              secundario: `${dataHoraBr(a.criadoEm)}${p.falharam ? ` · ${p.falharam} falharam` : ""}`,
              destaque: p.pendentes ? `${p.enviados}/${p.total} enviados` : `${p.enviados} enviados`,
            };
          })}
        />
      </Secao>
    </Pagina>
  );
}
