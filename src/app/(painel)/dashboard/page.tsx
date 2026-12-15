import Link from "next/link";
import { redirect } from "next/navigation";
import { pode } from "@/acesso/pode";
import { alertasSemRetorno } from "@/celulas/alertaSemRetorno";
import { alertasDeFalta } from "@/celulas/presenca";
import { Lista, MESES, mesDaUrl, reais, Secao, SeletorMes } from "@/componentes/ui";
import { resumoDashboard } from "@/dashboard/resumoDashboard";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { aniversariantesDoMes } from "@/mensagens/aniversarios";

type Props = { searchParams: Promise<{ month?: string }> };

/** Dashboard do pastor: resumo do mês (?month=YYYY-MM), alertas e aniversariantes. */
export default async function Dashboard({ searchParams }: Props) {
  const { nome, ator, igrejaId } = await exigirSessao();
  if (!pode(ator, "dashboard:ver")) redirect("/");

  const mes = mesDaUrl((await searchParams).month);

  const [resumo, semRetorno, faltas, aniversariantes] = await Promise.all([
    resumoDashboard(ator, igrejaId, mes, db),
    alertasSemRetorno(igrejaId, new Date(), db),
    alertasDeFalta({}, db),
    aniversariantesDoMes(igrejaId, { mes }, db),
  ]);
  if (!resumo.ok) redirect("/");
  const { financeiro: f, pessoas: p } = resumo;
  const conversao = p.visitantes > 0 ? Math.round((p.convertidos / p.visitantes) * 100) : null;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col">
      <div className="flex flex-col gap-6 p-5 pb-12">
        <SeletorMes rota="/dashboard" mes={mes} />

        {/* Celular: uma coluna. Desktop: números à esquerda, pendências e aniversários à direita. */}
        <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
        <div className="flex min-w-0 flex-col gap-6">
        <Secao titulo="Financeiro">
          <div className="rounded-xl border border-marca-borda bg-marca-fundo p-4">
            <p className="text-xs text-suave">Saldo do mês</p>
            <p className={`mt-1 text-3xl font-semibold tabular-nums ${f.saldoCentavos < 0 ? "text-erro" : "text-marca-claro"}`}>{reais(f.saldoCentavos)}</p>
            <BarraEntradasSaidas entradas={f.entradasCentavos} saidas={f.saidasCentavos} />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Numero rotulo="Dízimos" valor={reais(f.dizimosCentavos)} />
            <Numero rotulo="Ofertas" valor={reais(f.ofertasCentavos)} />
            <Numero rotulo="Entradas" valor={reais(f.entradasCentavos)} />
            <Numero rotulo="Saídas" valor={reais(f.saidasCentavos)} />
          </div>
        </Secao>

        <Secao titulo="Pessoas">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Numero rotulo="Visitantes no mês" valor={String(p.visitantes)} />
            <Numero rotulo="Viraram membros" valor={String(p.convertidos)} detalhe={conversao === null ? undefined : `${conversao}% de conversão`} />
            <Numero rotulo="Novos membros" valor={String(p.novosMembros)} />
            <Numero rotulo="Total de membros" valor={String(p.totalMembros)} />
          </div>
        </Secao>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
        <Secao titulo="Precisa de atenção" contador={semRetorno.length + faltas.length}>
          <Lista
            titulo="Visitantes sem retorno do líder (+72h)"
            vazio="Todos os líderes deram retorno."
            itens={semRetorno.map((a) => ({ chave: `${a.nome}-${a.celula}`, principal: a.nome, secundario: `${a.celula} · ${a.lider}`, destaque: `${Math.floor(a.horasSemRetorno / 24)} dias` }))}
          />
          <Lista
            titulo="Membros com 2 faltas seguidas"
            vazio="Ninguém com faltas seguidas."
            itens={faltas.map((a) => ({ chave: a.pessoaId, principal: a.nome, secundario: a.celula, destaque: a.ultimaPresenca ? `última: ${a.ultimaPresenca.split("-").reverse().join("/")}` : "sem presença" }))}
          />
        </Secao>

        <Secao titulo={`Aniversariantes de ${MESES[Number(mes.slice(5, 7)) - 1]}`} contador={aniversariantes.length}>
          <Lista
            vazio="Nenhum aniversariante cadastrado neste mês."
            itens={aniversariantes.map((a) => ({ chave: a.pessoaId, principal: a.nome, destaque: `dia ${a.dia}` }))}
          />
        </Secao>
        </div>
        </div>
      </div>
    </main>
  );
}


function Numero({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-borda bg-cartao p-4">
      <span className="text-xs text-suave">{rotulo}</span>
      <span className="text-xl font-semibold tabular-nums">{valor}</span>
      {detalhe ? <span className="text-xs text-marca-claro">{detalhe}</span> : null}
    </div>
  );
}

function BarraEntradasSaidas({ entradas, saidas }: { entradas: number; saidas: number }) {
  const total = entradas + saidas;
  if (total === 0) return <p className="mt-3 text-xs text-suave">Nenhum lançamento neste mês.</p>;
  const pct = Math.round((entradas / total) * 100);
  return (
    <div className="mt-4">
      <div className="flex h-2 overflow-hidden rounded-full bg-linha" role="img" aria-label={`Entradas ${pct}%, saídas ${100 - pct}%`}>
        <div className="bg-marca" style={{ width: `${pct}%` }} />
        <div className="bg-erro" style={{ width: `${100 - pct}%` }} />
      </div>
      <div className="mt-2 flex justify-between text-xs text-suave">
        <span><span className="mr-1 inline-block size-2 rounded-full bg-marca" />Entradas</span>
        <span><span className="mr-1 inline-block size-2 rounded-full bg-erro" />Saídas</span>
      </div>
    </div>
  );
}

