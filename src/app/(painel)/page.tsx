import Link from "next/link";
import { redirect } from "next/navigation";
import { pode } from "@/acesso/pode";
import { Pagina } from "@/componentes/ui";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";

/** Início: mostra só os atalhos que o papel da pessoa permite. */
export default async function Inicio() {
  const { nome, ator, igrejaId } = await exigirSessao();
  const ehPastor = pode(ator, "dashboard:ver");
  if (ehPastor) redirect("/dashboard");
  const saidasNovas = ehPastor
    ? await db.pessoa.count({ where: { igrejaId, optOutEm: { not: null }, optOutVistoEm: null } })
    : 0;
  const minhasCelulas = ator.celulasLideradas.length
    ? await db.celula.findMany({ where: { id: { in: [...ator.celulasLideradas] }, igrejaId }, orderBy: { nome: "asc" } })
    : [];

  type Atalho = { href: string; rotulo: string; dica: string; visivel: boolean; contador?: number };
  const atalhos: Atalho[] = [
    ...minhasCelulas.map((c) => ({ href: `/celulas/${c.id}`, rotulo: c.nome, dica: c.cep ? "Presença, visitantes e membros" : "Falta informar o endereço", visivel: true })),
    { href: "/dashboard", rotulo: "Dashboard do mês", dica: "Entradas, visitantes, alertas", visivel: ehPastor },
    { href: "/visitantes/novo", rotulo: "Cadastrar visitante", dica: "Recepção do culto", visivel: pode(ator, "visitante:cadastrar") },
    { href: "/financeiro", rotulo: "Financeiro", dica: "Dízimos, ofertas e despesas", visivel: pode(ator, "financeiro:ver") },
    { href: "/avisos", rotulo: "Enviar aviso", dica: "Mensagem para a igreja no WhatsApp", visivel: ehPastor },
    { href: "/saidas", rotulo: "Saídas", dica: "Quem pediu para não receber mensagens", visivel: ehPastor, contador: saidasNovas },
    { href: "/convites", rotulo: "Líderes e células", dica: "Convidar líder por link", visivel: pode(ator, "permissoes:gerenciar") },
    { href: "/importacao", rotulo: "Importar membros", dica: "Planilha CSV", visivel: pode(ator, "importacao:executar") },
  ].filter((a) => a.visivel);

  return (
    <Pagina>
      <nav className="flex flex-col gap-3" aria-label="Atalhos">
        {atalhos.map((a) => (
          <Link key={a.href} href={a.href} className="flex min-h-16 items-center gap-3 rounded-xl border border-borda bg-cartao px-4 py-3 hover:border-marca-borda">
            <span className="flex flex-1 flex-col">
              <span className="font-semibold">{a.rotulo}</span>
              <span className="text-xs text-suave">{a.dica}</span>
            </span>
            {a.contador ? <span className="rounded-full bg-erro px-2 py-0.5 text-xs font-bold text-fundo">{a.contador}</span> : null}
            <span aria-hidden="true" className="text-suave">›</span>
          </Link>
        ))}
        {atalhos.length === 0 ? <p className="text-sm text-suave">As telas do seu perfil ainda estão sendo construídas.</p> : null}
      </nav>
    </Pagina>
  );
}
