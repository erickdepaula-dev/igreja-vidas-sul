"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export type Icone =
  | "grafico" | "megafone" | "saida" | "pessoas" | "planilha" | "whatsapp" | "casa" | "mais" | "dinheiro"
  | "fila" | "convite" | "escudo" | "importar" | "menu";
/** `atalho`: entra na barra de baixo do celular (no máximo 3, na ordem do menu); `curto`: rótulo nela. */
export type ItemMenu = { href: string; rotulo: string; icone: Icone; contador?: number; alerta?: boolean; atalho?: boolean; curto?: string };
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
  fila: "M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  convite: "M4 6h16v12H4zM4 7l8 6 8-6",
  escudo: "M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6zM9 12l2 2 4-4",
  importar: "M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2",
  menu: "M4 7h16M4 12h16M4 17h16",
};

function Svg({ icone, tamanho = 20 }: { icone: Icone; tamanho?: number }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={CAMINHOS[icone]} />
    </svg>
  );
}

function Contador({ i }: { i: ItemMenu }) {
  if (i.contador) return <span className="rounded-full bg-erro px-1.5 text-xs font-bold text-fundo">{i.contador}</span>;
  if (i.alerta) return <span className="size-2 rounded-full bg-erro" aria-label="precisa de atenção" />;
  return null;
}

type Props = { grupos: GrupoMenu[]; nome: string; sair: () => Promise<void> };

export function Menu({ grupos, nome, sair }: Props) {
  const caminho = usePathname();
  // A folha guarda em que página foi aberta: ao navegar, ela fecha sozinha.
  const [abertaEm, setAbertaEm] = useState<string | null>(null);
  const aberta = abertaEm === caminho;
  const fechar = () => setAbertaEm(null);

  const itens = grupos.flatMap((g) => g.itens);
  const ativo = (href: string) => caminho === href || (href !== "/" && caminho.startsWith(`${href}/`));
  const atual = itens.find((i) => ativo(i.href));
  const atalhos = (itens.some((i) => i.atalho) ? itens.filter((i) => i.atalho) : itens).slice(0, 3);
  const pendenciasNoMais = itens.some((i) => !atalhos.includes(i) && (i.contador || i.alerta));

  // Folha aberta: Esc fecha e a página de trás não rola.
  useEffect(() => {
    if (!aberta) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAbertaEm(null); };
    window.addEventListener("keydown", esc);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = overflow;
    };
  }, [aberta]);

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
              className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm text-[#c9c9c4] transition-colors duration-150 hover:bg-cartao hover:text-texto aria-[current=page]:bg-marca-fundo aria-[current=page]:font-semibold aria-[current=page]:text-marca-claro"
            >
              <Svg icone={i.icone} />
              <span className="flex-1 truncate">{i.rotulo}</span>
              <Contador i={i} />
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );

  const conta = (
    <div className="flex items-center gap-3 border-t border-linha pt-4">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-marca-fundo text-sm font-bold text-marca-claro">
        {nome.trim().charAt(0).toUpperCase()}
      </span>
      <Link href="/conta" className="min-w-0 flex-1 truncate text-sm hover:text-marca-claro">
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

  const abaCelular = "pressionavel flex min-w-0 flex-1 flex-col items-center justify-center gap-1 pt-2 pb-1.5 text-[11px] font-medium text-suave";

  return (
    <>
      {/* Desktop: barra lateral fixa */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-8 border-r border-linha bg-[#0e0e0e] p-5 lg:flex">
        {marca}
        <div className="flex-1 overflow-y-auto">{lista}</div>
        {conta}
      </aside>

      {/* Celular: topo só com a marca e o nome da tela */}
      <header className="sticky top-0 z-20 border-b border-linha bg-fundo/95 px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur lg:hidden">
        {marca}
      </header>

      {/* Celular: atalhos ao alcance do polegar */}
      <nav
        aria-label="Atalhos"
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-linha bg-[#0e0e0e]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        {atalhos.map((i) => (
          <Link key={i.href} href={i.href} aria-current={ativo(i.href) ? "page" : undefined} className={`${abaCelular} aria-[current=page]:text-marca-claro`}>
            <span className="relative">
              <Svg icone={i.icone} tamanho={22} />
              {i.contador || i.alerta ? <span className="absolute -top-0.5 -right-1 size-2 rounded-full bg-erro" /> : null}
            </span>
            <span className="max-w-full truncate px-1">{i.curto ?? i.rotulo}</span>
          </Link>
        ))}
        <button type="button" onClick={() => setAbertaEm(caminho)} aria-expanded={aberta} aria-controls="folha-menu" className={abaCelular}>
          <span className="relative">
            <Svg icone="menu" tamanho={22} />
            {pendenciasNoMais ? <span className="absolute -top-0.5 -right-1 size-2 rounded-full bg-erro" /> : null}
          </span>
          Mais
        </button>
      </nav>

      {aberta ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Fechar menu" onClick={fechar} className="animar-surgir absolute inset-0 bg-black/60" />
          <div
            id="folha-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="animar-folha absolute inset-x-0 bottom-0 flex max-h-[85dvh] flex-col gap-5 overscroll-contain rounded-t-2xl border-t border-borda bg-[#0e0e0e] px-3 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
          >
            <div className="mx-auto h-1 w-10 shrink-0 rounded-full bg-borda" aria-hidden="true" />
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain" onClick={(e) => { if ((e.target as HTMLElement).closest("a")) fechar(); }}>
              {lista}
            </div>
            <div className="px-2">{conta}</div>
          </div>
        </div>
      ) : null}
    </>
  );
}
