import Link from "next/link";
import type { ReactNode } from "react";
import { FUSO_IGREJA } from "@/dominio/janelaDeEnvio";

/** Conteúdo de uma tela do painel (o menu vem do layout). */
export function Pagina({ largura = "md", children }: { largura?: "md" | "3xl" | "6xl"; children: ReactNode }) {
  return (
    <main className={`mx-auto flex w-full flex-col ${{ md: "max-w-md", "3xl": "max-w-3xl", "6xl": "max-w-6xl" }[largura]}`}>
      <div className="flex flex-col gap-6 p-5 pb-12">{children}</div>
    </main>
  );
}

export function Secao({ titulo, contador, children }: { titulo: string; contador?: number; children: ReactNode }) {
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

export const classeBotao = "pressionavel h-[52px] rounded-xl bg-marca px-4 text-base font-bold text-fundo hover:bg-[#6ad95a] disabled:opacity-60";
export const classeBotaoSecundario = "pressionavel h-[52px] rounded-xl border border-marca px-4 text-base font-semibold text-marca hover:bg-marca-fundo";
export const classeCartao = "rounded-xl border border-borda bg-cartao";
export const classeCampo = "h-12 min-w-0 rounded-[10px] border border-borda bg-cartao px-3.5 text-base text-texto";

export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const nomeDoMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`;
/** "Dezembro de 2026": maiúscula só na primeira letra (o CSS capitalize faria "Dezembro De"). */
export const tituloDoMes = (mes: string) => { const n = nomeDoMes(mes); return n.charAt(0).toUpperCase() + n.slice(1); };
export const reais = (centavos: number) => (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** "YYYY-MM" de hoje no fuso da igreja. */
export function mesAtual(): string {
  return hojeNaIgreja().slice(0, 7);
}

/** "YYYY-MM-DD" de hoje no fuso da igreja. */
export function hojeNaIgreja(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO_IGREJA, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function deslocarMes(mes: string, delta: number): string {
  const d = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Mês válido de ?month=, senão o atual. */
export const mesDaUrl = (pedido?: string) => (pedido && /^\d{4}-(0[1-9]|1[0-2])$/.test(pedido) ? pedido : mesAtual());

export function SeletorMes({ rota, mes }: { rota: string; mes: string }) {
  const atual = mesAtual();
  const seta = "pressionavel grid size-11 place-items-center rounded-lg border border-borda bg-cartao text-lg hover:border-marca";
  return (
    <nav aria-label="Mês" className="flex items-center justify-between gap-2">
      <Link href={`${rota}?month=${deslocarMes(mes, -1)}`} aria-label="Mês anterior" className={seta}>‹</Link>
      <div className="text-center">
        <h1 className="text-lg font-semibold">{tituloDoMes(mes)}</h1>
        {mes === atual ? <p className="text-xs text-suave">mês atual</p> : <Link href={rota} className="text-xs text-marca-claro underline">voltar ao mês atual</Link>}
      </div>
      <Link href={`${rota}?month=${deslocarMes(mes, 1)}`} aria-label="Próximo mês" className={seta}>›</Link>
    </nav>
  );
}

export type ItemLista = { chave: string; principal: string; secundario?: string; destaque?: ReactNode; href?: string };

export function Lista({ titulo, vazio, itens }: { titulo?: string; vazio: string; itens: ItemLista[] }) {
  return (
    <div className={classeCartao}>
      {titulo ? <h3 className="border-b border-linha px-4 py-3 text-sm font-semibold">{titulo}</h3> : null}
      {itens.length === 0 ? (
        <p className="px-4 py-4 text-sm text-suave">{vazio}</p>
      ) : (
        <ul className="divide-y divide-linha">
          {itens.map((i) => (
            <li key={i.chave}>
              <ConteudoItem item={i} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const dataBr = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "UTC" });
export const dataHoraBr = (d: Date) => d.toLocaleString("pt-BR", { timeZone: FUSO_IGREJA, dateStyle: "short", timeStyle: "short" });

function ConteudoItem({ item: i }: { item: ItemLista }) {
  const conteudo = (
    <>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{i.principal}</p>
        {i.secundario ? <p className="truncate text-xs text-suave">{i.secundario}</p> : null}
      </div>
      {i.destaque ? <span className="shrink-0 text-xs text-suave">{i.destaque}</span> : null}
    </>
  );
  const classe = "flex items-center justify-between gap-3 px-4 py-3";
  return i.href ? <Link href={i.href} className={`${classe} hover:bg-linha`}>{conteudo}</Link> : <div className={classe}>{conteudo}</div>;
}
