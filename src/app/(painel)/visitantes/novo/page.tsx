import { redirect } from "next/navigation";
import { pode } from "@/acesso/pode";
import { Lista, Secao } from "@/componentes/ui";
import { FUSO_IGREJA } from "@/dominio/janelaDeEnvio";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { telefoneLegivel } from "@/mensagens/whatsapp";
import { visitantesDoDia } from "@/visitantes/visitantesDoDia";
import { FormVisitante } from "./FormVisitante";

const hora = (d: Date) => d.toLocaleTimeString("pt-BR", { timeZone: FUSO_IGREJA, hour: "2-digit", minute: "2-digit" });

/** Recepção do culto: cadastro do visitante e, abaixo, quem já foi cadastrado hoje. */
export default async function PaginaNovoVisitante() {
  const { ator, igrejaId } = await exigirSessao();
  if (!pode(ator, "visitante:cadastrar")) redirect("/");
  const hoje = await visitantesDoDia(ator, igrejaId, new Date(), db);
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <FormVisitante />
      {hoje ? (
        <div className="px-5 pb-12">
          <Secao titulo="Visitantes de hoje" contador={hoje.length}>
            <Lista
              vazio="Ninguém cadastrado hoje ainda."
              itens={hoje.map((v) => ({
                chave: v.visitaId,
                principal: v.nome,
                secundario: `${telefoneLegivel(v.telefone)} · ${hora(v.em)}`,
                destaque: v.vezes > 1 ? <span className="text-marca-claro">{v.vezes}ª visita</span> : "1ª visita",
              }))}
            />
          </Secao>
        </div>
      ) : null}
    </main>
  );
}
