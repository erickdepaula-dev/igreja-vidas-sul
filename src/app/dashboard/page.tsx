import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { pode } from "@/acesso/pode";
import { alertasSemRetorno } from "@/celulas/alertaSemRetorno";
import { alertasDeFalta } from "@/celulas/presenca";
import { Cabecalho } from "@/componentes/Cabecalho";
import { resumoDashboard } from "@/dashboard/resumoDashboard";
import { FUSO_IGREJA } from "@/dominio/janelaDeEnvio";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { aniversariantesDoMes } from "@/mensagens/aniversarios";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function mesAtual(): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO_IGREJA, year: "numeric", month: "2-digit" }).formatToParts(new Date());
  return `${p.find((x) => x.type === "year")?.value}-${p.find((x) => x.type === "month")?.value}`;
}

function deslocar(mes: string, delta: number): string {
  const a = Number(mes.slice(0, 4));
  const m = Number(mes.slice(5, 7));
  const d = new Date(Date.UTC(a, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

const nomeDoMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`;
const reais = (centavos: number) => (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

type Props = { searchParams: Promise<{ month?: string }> };

/** Dashboard do pastor: resumo do mês (?month=YYYY-MM), alertas e aniversariantes. */
export default async function Dashboard({ searchParams }: Props) {
  const { nome, ator, igrejaId } = await exigirSessao();
  if (!pode(ator, "dashboard:ver")) redirect("/");

  const atual = mesAtual();
  const pedido = (await searchParams).month;
  const mes = pedido && /^\d{4}-(0[1-9]|1[0-2])$/.test(pedido) ? pedido : atual;

  const [resumo, semRetorno, faltas, aniversariantes] = await Promise.all([
    resumoDashboard(ator, igrejaId, mes, db),
    alertasSemRetorno(igrejaId, new Date(), db),
    alertasDeFalta({}, db),
    aniversariantesDoMes(igrejaId, { mes }, db),
  ]);
  if (!resumo.ok) redirect("/");
  const { financeiro: f, pessoas: p } = resumo;
  const conversao = p.visitantes > 0 ? Math.round((p.convertidos / p.visitantes) * 100) : null;
  const ehAtual = mes === atual;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col">
      <Cabecalho subtitulo={`Olá, ${nome}`} />

      <div className="flex flex-col gap-6 p-5 pb-12">
        <nav aria-label="Mês" className="flex items-center justify-between gap-2">
          <Link href={`/dashboard?month=${deslocar(mes, -1)}`} aria-label="Mês anterior" className="grid size-11 place-items-center rounded-lg border border-borda bg-cartao text-lg">‹</Link>
          <div className="text-center">
            <h1 className="text-lg font-semibold capitalize">{nomeDoMes(mes)}</h1>
            {ehAtual ? <p className="text-xs text-suave">mês atual</p> : <Link href="/dashboard" className="text-xs text-marca-claro underline">voltar ao mês atual</Link>}
          </div>
          <Link href={`/dashboard?month=${deslocar(mes, 1)}`} aria-label="Próximo mês" className="grid size-11 place-items-center rounded-lg border border-borda bg-cartao text-lg">›</Link>
        </nav>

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
    </main>
  );
}

function Secao({ titulo, contador, children }: { titulo: string; contador?: number; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="flex items-center gap-2 font-titulo text-sm tracking-[1.5px] text-marca-claro uppercase">
        {titulo}
        {contador ? <span className="rounded-full bg-marca-fundo px-2 py-0.5 font-sans text-xs tracking-normal text-marca-claro">{contador}</span> : null}
      </h2>
      {children}
    </section>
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

type Item = { chave: string; principal: string; secundario?: string; destaque: string };

function Lista({ titulo, vazio, itens }: { titulo?: string; vazio: string; itens: Item[] }) {
  return (
    <div className="rounded-xl border border-borda bg-cartao">
      {titulo ? <h3 className="border-b border-linha px-4 py-3 text-sm font-semibold">{titulo}</h3> : null}
      {itens.length === 0 ? (
        <p className="px-4 py-4 text-sm text-suave">{vazio}</p>
      ) : (
        <ul className="divide-y divide-linha">
          {itens.map((i) => (
            <li key={i.chave} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{i.principal}</p>
                {i.secundario ? <p className="truncate text-xs text-suave">{i.secundario}</p> : null}
              </div>
              <span className="shrink-0 text-xs text-suave">{i.destaque}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
