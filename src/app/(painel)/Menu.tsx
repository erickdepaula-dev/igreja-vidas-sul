"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export type Icone = "grafico" | "megafone" | "saida" | "pessoas" | "planilha" | "whatsapp" | "casa" | "mais" | "dinheiro";
export type ItemMenu = { href: string; rotulo: string; icone: Icone; contador?: number; alerta?: boolean };
export type GrupoMenu = { titulo: string; itens: ItemMenu[] };

const CAMINHOS: Record<Icone, string> = {
  grafico: "M3 3v18h18M7 15l4-4 3 3 5-6",
  megafone: "M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1Zm13-3a5 5 0 0 1 0 8m3-11a9 9 0 0 1 0 14",
  saida: "M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l-5-5 5-5M5 12h12",
  pessoas: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm13 10v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
  planilha: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h8M8 9h2",
  whatsapp: "M21 11.5a8.4 8.4 0 0 1-12.3 7.5L3 21l2-5.6A8.4 8.4 0 1 1 21 11.5Z",
  casa: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  mais: "M12 5v14M5 12h14",
  dinheiro: "M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
};

function Svg({ icone }: { icone: Icone }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={CAMINHOS[icone]} />
    </svg>
  );
}

type Props = { grupos: GrupoMenu[]; nome: string; sair: () => Promise<void> };

export function Menu({ grupos, nome, sair }: Props) {
  const caminho = usePathname();
  const [aberto, setAberto] = useState(false);
  const ativo = (href: string) => caminho === href || caminho.startsWith(`${href}/`);
  const atual = grupos.flatMap((g) => g.itens).find((i) => ativo(i.href));
  const pendencias = grupos.flatMap((g) => g.itens).some((i) => i.contador || i.alerta);

  const lista = (
    <nav aria-label="Menu principal" className="flex flex-col gap-6">
      {grupos.map((g) => (
        <div key={g.titulo} className="flex flex-col gap-1">
          <p className="px-3 pb-1 font-titulo text-[11px] tracking-[1.5px] text-suave uppercase">{g.titulo}</p>
          {g.itens.map((i) => (
            <Link
              key={i.href}
              href={i.href}
              aria-current={ativo(i.href) ? "page" : undefined}
              className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm text-[#c9c9c4] hover:bg-cartao hover:text-texto aria-[current=page]:bg-marca-fundo aria-[current=page]:font-semibold aria-[current=page]:text-marca-claro"
            >
              <Svg icone={i.icone} />
              <span className="flex-1 truncate">{i.rotulo}</span>
              {i.contador ? <span className="rounded-full bg-erro px-1.5 text-xs font-bold text-fundo">{i.contador}</span> : null}
              {i.alerta ? <span className="size-2 rounded-full bg-erro" aria-label="precisa de atenção" /> : null}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );

  const rodape = (
    <div className="flex items-center gap-3 border-t border-linha pt-4">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-marca-fundo text-sm font-bold text-marca-claro">
        {nome.trim().charAt(0).toUpperCase()}
      </span>
      <Link href="/conta" className="min-w-0 flex-1 truncate text-sm hover:text-marca-claro" title="Minha conta">
        {nome}
        <span className="block text-xs text-suave">Minha conta</span>
      </Link>
      <form action={sair}>
        <button type="submit" className="min-h-11 rounded-lg px-2 text-sm font-semibold text-suave hover:text-texto">Sair</button>
      </form>
    </div>
  );

  const marca = (
    <Link href="/" className="flex flex-col" aria-label="Início">
      <span className="font-titulo text-[13px] tracking-[2px] text-marca-claro">VIDAS SUL</span>
      <span className="text-xs text-suave">{atual?.rotulo ?? "Início"}</span>
    </Link>
  );

  return (
    <>
      {/* Desktop: barra lateral fixa */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-8 border-r border-linha bg-[#0e0e0e] p-5 lg:flex">
        {marca}
        <div className="flex-1 overflow-y-auto">{lista}</div>
        {rodape}
      </aside>

      {/* Celular: barra no topo com gaveta */}
      <header className="sticky top-0 z-20 border-b border-linha bg-fundo/95 backdrop-blur lg:hidden">
        <div className="flex items-center gap-3 px-5 py-3">
          <div className="flex-1">{marca}</div>
          <button
            type="button"
            onClick={() => setAberto((a) => !a)}
            aria-expanded={aberto}
            aria-controls="menu-celular"
            className="relative grid size-11 place-items-center rounded-lg border border-borda"
          >
            <span className="sr-only">{aberto ? "Fechar menu" : "Abrir menu"}</span>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d={aberto ? "M6 6l12 12M18 6 6 18" : "M4 7h16M4 12h16M4 17h16"} />
            </svg>
            {pendencias && !aberto ? <span className="absolute top-2 right-2 size-2 rounded-full bg-erro" /> : null}
          </button>
        </div>
        {aberto ? (
          <div id="menu-celular" className="flex max-h-[calc(100dvh-68px)] flex-col gap-6 overflow-y-auto border-t border-linha px-3 py-4" onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setAberto(false); }}>
            {lista}
            <div className="px-2">{rodape}</div>
          </div>
        ) : null}
      </header>
    </>
  );
}
