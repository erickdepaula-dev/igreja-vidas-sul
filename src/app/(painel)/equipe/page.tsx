import { redirect } from "next/navigation";
import { pode } from "@/acesso/pode";
import { emailInterno } from "@/acesso/equipe";
import { classeCartao, Pagina, Secao } from "@/componentes/ui";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { telefoneLegivel } from "@/mensagens/whatsapp";
import { EditarMembro, NovoMembro, ROTULO_PAPEL } from "./Formularios";

const ORDEM = ["pastor", "diacono", "lider", "financeiro_lancar", "financeiro_ver"];

/** Equipe e permissões (só o pastor): contas, papéis, senha e acesso. */
export default async function Equipe() {
  const { ator, igrejaId, usuarioId } = await exigirSessao();
  if (!pode(ator, "permissoes:gerenciar")) redirect("/");

  const celulas = (await db.celula.findMany({ where: { igrejaId }, include: { lideres: { include: { usuario: { select: { nome: true } } } } }, orderBy: { nome: "asc" } }))
    .map((c) => ({ id: c.id, nome: c.nome, lideres: c.lideres.map((l) => l.usuario.nome).join(", ") }));
  const usuarios = await db.usuario.findMany({
    where: { igrejaId },
    include: { papeis: true, celulas: true },
    orderBy: [{ ativo: "desc" }, { nome: "asc" }],
  });

  return (
    <Pagina largura="3xl">
      <header>
        <h1 className="text-2xl font-bold">Equipe e permissões</h1>
        <p className="mt-1 text-sm text-suave">Crie contas para diáconos, financeiro e outros pastores. Líderes podem entrar pelo convite em Líderes e células ou ser criados aqui e ligados às células.</p>
      </header>

      {/* Recolhido: no celular a lista da equipe, que é o mais consultado, aparece logo. */}
      <details className="group">
        <summary className="pressionavel flex h-12 cursor-pointer list-none items-center justify-center gap-2 rounded-xl border border-dashed border-borda text-sm font-semibold text-marca-claro hover:border-marca [&::-webkit-details-marker]:hidden">
          <span aria-hidden="true" className="transition-transform duration-200 group-open:rotate-45">+</span> Nova conta
        </summary>
        <div className="animar-surgir mt-3">
          <NovoMembro />
        </div>
      </details>

      <Secao titulo="Pessoas com acesso" contador={usuarios.filter((u) => u.ativo).length}>
        <ul className="flex flex-col gap-3">
          {usuarios.map((u) => {
            const papeis = u.papeis.map((p) => p.papel).sort((a, b) => ORDEM.indexOf(a) - ORDEM.indexOf(b));
            const email = emailInterno(u.email) ? "" : u.email;
            const entra = [u.usuario, u.telefone ? telefoneLegivel(u.telefone) : null, email || null].filter(Boolean).join(" · ");
            return (
              <li key={u.id}>
                <details className={`${classeCartao} group ${u.ativo ? "" : "opacity-60"}`}>
                  <summary className="flex cursor-pointer list-none items-center gap-3 p-4">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-marca-fundo font-bold text-marca-claro">
                      {u.nome.trim().charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">
                        {u.nome}
                        {u.id === usuarioId ? <span className="ml-2 text-xs font-normal text-suave">(você)</span> : null}
                        {!u.ativo ? <span className="ml-2 text-xs font-normal text-erro">sem acesso</span> : null}
                      </span>
                      <span className="block truncate text-xs text-suave">{entra || "sem forma de entrar"}</span>
                      <span className="mt-1 flex flex-wrap gap-1">
                        {papeis.map((p) => (
                          <span key={p} className="rounded-full bg-linha px-2 py-0.5 text-[11px] text-[#c9c9c4]">{ROTULO_PAPEL[p]?.nome ?? p}</span>
                        ))}
                      </span>
                    </span>
                    <span aria-hidden="true" className="text-suave transition group-open:rotate-90">›</span>
                  </summary>
                  <EditarMembro
                    souEu={u.id === usuarioId}
                    celulas={celulas}
                    m={{ id: u.id, nome: u.nome, usuario: u.usuario ?? "", email, telefone: u.telefone ?? "", papeis, ativo: u.ativo, celulas: u.celulas.map((c) => c.celulaId) }}
                  />
                </details>
              </li>
            );
          })}
        </ul>
      </Secao>
    </Pagina>
  );
}
