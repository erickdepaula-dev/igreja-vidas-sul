import { redirect } from "next/navigation";
import { pode } from "@/acesso/pode";
import { dataBr, hojeNaIgreja, mesDaUrl, Pagina, reais, Secao, SeletorMes, classeCartao } from "@/componentes/ui";
import { lancamentosDoMes } from "@/financeiro/lancamentos";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { ConfirmarAcao } from "@/componentes/ConfirmarAcao";
import { apagarLancamento } from "./acoes";
import { FormLancamento } from "./FormLancamento";

const ROTULO = { dizimo: "Dízimo", oferta: "Oferta", despesa: "Despesa" } as const;

type Props = { searchParams: Promise<{ month?: string }> };

export default async function Financeiro({ searchParams }: Props) {
  const { nome, ator, igrejaId } = await exigirSessao();
  const mes = mesDaUrl((await searchParams).month);
  const lista = await lancamentosDoMes(ator, igrejaId, mes, db);
  if (!lista) redirect("/");
  const podeLancar = pode(ator, "financeiro:lancar");

  const entradas = lista.filter((l) => l.tipo !== "despesa").reduce((s, l) => s + l.valorCentavos, 0);
  const saidas = lista.filter((l) => l.tipo === "despesa").reduce((s, l) => s + l.valorCentavos, 0);

  return (
    <Pagina largura="3xl">
      <SeletorMes rota="/financeiro" mes={mes} />

      <div className="grid grid-cols-3 gap-3">
        <Resumo rotulo="Entradas" valor={reais(entradas)} />
        <Resumo rotulo="Saídas" valor={reais(saidas)} />
        <Resumo rotulo="Saldo" valor={reais(entradas - saidas)} destaque={entradas - saidas < 0 ? "text-erro" : "text-marca-claro"} />
      </div>

      {podeLancar ? (
        <Secao titulo="Novo lançamento">
          <FormLancamento hoje={hojeNaIgreja()} />
        </Secao>
      ) : null}

      <Secao titulo="Lançamentos do mês" contador={lista.length}>
        <div className={classeCartao}>
          {lista.length === 0 ? (
            <p className="px-4 py-4 text-sm text-suave">Nenhum lançamento neste mês.</p>
          ) : (
            <ul className="divide-y divide-linha">
              {lista.map((l) => (
                <li key={l.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{l.categoria ?? ROTULO[l.tipo]}</p>
                    <p className="truncate text-xs text-suave">
                      {dataBr(l.data)} · {ROTULO[l.tipo]}{l.descricao ? ` · ${l.descricao}` : ""}
                    </p>
                  </div>
                  <span className={`shrink-0 text-sm font-semibold tabular-nums ${l.tipo === "despesa" ? "text-erro" : "text-marca-claro"}`}>
                    {l.tipo === "despesa" ? "−" : "+"} {reais(l.valorCentavos)}
                  </span>
                  {podeLancar ? (
                    <form action={apagarLancamento}>
                      <input type="hidden" name="id" value={l.id} />
                      <ConfirmarAcao ariaLabel={`Excluir lançamento de ${reais(l.valorCentavos)}`} compacto pergunta={`Apagar o lançamento de ${reais(l.valorCentavos)}?`} confirmar="Apagar" className="grid size-11 place-items-center rounded-lg text-suave hover:text-erro">✕</ConfirmarAcao>
                    </form>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Secao>
    </Pagina>
  );
}

function Resumo({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: string }) {
  return (
    <div className={`${classeCartao} flex flex-col gap-1 p-3`}>
      <span className="text-xs text-suave">{rotulo}</span>
      <span className={`text-base font-semibold tabular-nums sm:text-lg ${destaque ?? ""}`}>{valor}</span>
    </div>
  );
}
