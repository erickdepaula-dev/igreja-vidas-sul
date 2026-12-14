import Link from "next/link";
import { redirect } from "next/navigation";
import { pode } from "@/acesso/pode";
import { resumoDoLider } from "@/celulas/resumoDoLider";
import { hojeNaIgreja, Pagina } from "@/componentes/ui";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { LiderInicio } from "./LiderInicio";
import { NovaCelula } from "./NovaCelula";

/** Início: o pastor vai ao dashboard; o líder vê as pendências das células; os demais, atalhos do papel. */
export default async function Inicio() {
  const { nome, ator, igrejaId } = await exigirSessao();
  if (pode(ator, "dashboard:ver")) redirect("/dashboard");
  const celulas = await resumoDoLider(igrejaId, ator.celulasLideradas, new Date(), db);
  const liderSemCelula = ator.papeis.includes("lider") && ator.celulasLideradas.length === 0;

  const atalhos = [
    { href: "/visitantes/novo", rotulo: "Cadastrar visitante", dica: "Recepção do culto", visivel: pode(ator, "visitante:cadastrar") },
    { href: "/financeiro", rotulo: "Financeiro", dica: "Dízimos, ofertas e despesas", visivel: pode(ator, "financeiro:ver") },
  ].filter((a) => a.visivel);

  return (
    <Pagina>
      {celulas.length > 0 ? <LiderInicio nome={nome} hoje={hojeNaIgreja()} celulas={celulas} /> : null}
      {liderSemCelula ? <NovaCelula nome={nome} /> : null}
      {atalhos.length > 0 ? (
        <nav className="flex flex-col gap-3" aria-label="Atalhos">
          {atalhos.map((a) => (
            <Link key={a.href} href={a.href} className="flex min-h-16 items-center gap-3 rounded-xl border border-borda bg-cartao px-4 py-3 hover:border-marca-borda">
              <span className="flex flex-1 flex-col">
                <span className="font-semibold">{a.rotulo}</span>
                <span className="text-xs text-suave">{a.dica}</span>
              </span>
              <span aria-hidden="true" className="text-suave">›</span>
            </Link>
          ))}
        </nav>
      ) : null}
      {!liderSemCelula && celulas.length === 0 && atalhos.length === 0 ? (
        <p className="text-sm text-suave">Seu acesso ainda não tem telas liberadas. Fale com o pastor.</p>
      ) : null}
    </Pagina>
  );
}
