import Link from "next/link";
import { redirect } from "next/navigation";
import { classeCampo, classeCartao, dataBr, Pagina } from "@/componentes/ui";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { telefoneLegivel } from "@/mensagens/whatsapp";
import { FILTROS, listarPessoas, type Filtro, type LinhaPessoa } from "@/pessoas/pessoas";
import { ROTULO_STATUS } from "@/pessoas/rotulos";

const ROTULO_FILTRO: Record<Filtro, string> = {
  todos: "Todos",
  membros: "Membros",
  visitantes: "Visitantes",
  sem_celula: "Sem célula",
  faltosos: "2+ faltas seguidas",
  sem_mensagens: "Não recebem mensagens",
};

type Props = { searchParams: Promise<{ q?: string; filtro?: string; celula?: string; pagina?: string; salvo?: string }> };

/** Membros e visitantes (só o pastor): célula, frequência e faltas. */
export default async function Pessoas({ searchParams }: Props) {
  const { ator, igrejaId } = await exigirSessao();
  const p = await searchParams;
  const filtro: Filtro = (FILTROS as readonly string[]).includes(p.filtro ?? "") ? (p.filtro as Filtro) : "todos";
  const pagina = Math.max(1, Number(p.pagina) || 1);
  const [r, celulas] = await Promise.all([
    listarPessoas(ator, igrejaId, { busca: p.q, filtro, celulaId: p.celula || undefined, pagina }, db),
    db.celula.findMany({ where: { igrejaId }, orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
  ]);
  if (!r) redirect("/");

  const link = (mudar: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    const tudo = { q: p.q, filtro: filtro === "todos" ? undefined : filtro, celula: p.celula, ...mudar };
    for (const [k, v] of Object.entries(tudo)) if (v) q.set(k, v);
    const s = q.toString();
    return s ? `/pessoas?${s}` : "/pessoas";
  };
  const paginas = Math.max(1, Math.ceil(r.total / r.porPagina));

  return (
    <Pagina largura="3xl">
      <header>
        <h1 className="text-2xl font-bold">Membros e visitantes</h1>
        <p className="mt-1 text-sm text-suave">Célula de cada pessoa, frequência nos últimos encontros e faltas seguidas.</p>
        {p.salvo ? <p role="status" className="animar-surgir mt-3 rounded-xl border border-marca-borda bg-marca-fundo px-4 py-3 text-sm text-marca-claro">Dados de {p.salvo} salvos.</p> : null}
      </header>

      <form className="flex flex-col gap-3 sm:flex-row" role="search">
        {filtro !== "todos" ? <input type="hidden" name="filtro" value={filtro} /> : null}
        <input name="q" defaultValue={p.q} placeholder="Buscar por nome ou telefone" aria-label="Buscar" className={`${classeCampo} sm:flex-1`} />
        <select name="celula" defaultValue={p.celula ?? ""} aria-label="Célula" className={`${classeCampo} sm:w-56`}>
          <option value="">Todas as células</option>
          {celulas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
        <button type="submit" className="h-12 rounded-[10px] bg-marca px-5 text-sm font-bold text-fundo">Buscar</button>
      </form>

      <nav aria-label="Filtros" className="-mx-5 overflow-x-auto px-5">
        <div className="flex min-w-max gap-2">
          {FILTROS.map((f) => (
            <Link
              key={f}
              href={link({ filtro: f === "todos" ? undefined : f, pagina: undefined })}
              aria-current={filtro === f ? "page" : undefined}
              className="pressionavel flex h-11 items-center rounded-full border border-borda px-4 text-sm text-[#c9c9c4] transition-colors duration-150 hover:text-texto aria-[current=page]:border-marca aria-[current=page]:bg-marca-fundo aria-[current=page]:text-marca-claro"
            >
              {ROTULO_FILTRO[f]}
            </Link>
          ))}
        </div>
      </nav>

      <p className="-mt-2 text-sm text-suave">{r.total} pessoa(s)</p>

      {r.linhas.length === 0 ? (
        <p className={`${classeCartao} p-4 text-sm text-suave`}>Ninguém encontrado com esses filtros.</p>
      ) : (
        <ul className={`${classeCartao} divide-y divide-linha`}>
          {r.linhas.map((l) => <Linha key={l.id} l={l} />)}
        </ul>
      )}

      {paginas > 1 ? (
        <nav aria-label="Páginas" className="flex items-center justify-between text-sm">
          {pagina > 1 ? <Link href={link({ pagina: String(pagina - 1) })} className="text-marca-claro underline">‹ Anterior</Link> : <span />}
          <span className="text-suave">Página {pagina} de {paginas}</span>
          {pagina < paginas ? <Link href={link({ pagina: String(pagina + 1) })} className="text-marca-claro underline">Próxima ›</Link> : <span />}
        </nav>
      ) : null}
    </Pagina>
  );
}

function Linha({ l }: { l: LinhaPessoa }) {
  const f = l.frequencia;
  return (
    <li>
      <Link href={`/pessoas/${l.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-linha">
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">
            {l.nome}
            {l.saiuDasMensagens ? <span className="ml-2 text-xs text-erro">saiu das mensagens</span> : null}
          </p>
          <p className="truncate text-xs text-suave">
            {ROTULO_STATUS[l.status]} · {telefoneLegivel(l.telefone)} · {l.celula ? `${l.celula.nome} (${l.celula.lider})` : "sem célula"}
          </p>
        </div>
        {f ? (
          <div className="shrink-0 text-right">
            {f.faltasSeguidas >= 2 ? (
              <p className="rounded-full bg-erro px-2 py-0.5 text-xs font-bold text-fundo">{f.faltasSeguidas} faltas seguidas</p>
            ) : f.registrados ? (
              <p className="text-sm font-semibold tabular-nums">{f.presentes}/{f.registrados}</p>
            ) : (
              <p className="text-xs text-suave">sem presença</p>
            )}
            <p className="text-[11px] text-suave">{f.ultimaPresenca ? `última: ${dataBr(f.ultimaPresenca)}` : f.registrados ? "nunca presente" : ""}</p>
          </div>
        ) : null}
        <span aria-hidden="true" className="text-suave">›</span>
      </Link>
    </li>
  );
}
