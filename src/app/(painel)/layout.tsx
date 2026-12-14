import type { ReactNode } from "react";
import { pode } from "@/acesso/pode";
import { sair } from "@/componentes/acoesSessao";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { Menu, type GrupoMenu } from "./Menu";

/** Painel logado: menu lateral (desktop) ou gaveta no topo (celular). Cada grupo aparece só para quem pode. */
export default async function LayoutPainel({ children }: { children: ReactNode }) {
  const { nome, ator, igrejaId } = await exigirSessao();
  const ehPastor = pode(ator, "dashboard:ver");

  const [saidasNovas, minhasCelulas, whatsapp, conversasAguardando, semCelula] = await Promise.all([
    ehPastor ? db.pessoa.count({ where: { igrejaId, optOutEm: { not: null }, optOutVistoEm: null } }) : 0,
    ator.celulasLideradas.length
      ? db.celula.findMany({ where: { id: { in: [...ator.celulasLideradas] }, igrejaId }, orderBy: { nome: "asc" }, select: { id: true, nome: true } })
      : [],
    ehPastor ? db.configuracaoWhatsApp.findUnique({ where: { igrejaId }, select: { conectado: true } }) : null,
    ehPastor ? db.conversa.count({ where: { igrejaId, modo: "humano", naoLida: true } }) : 0,
    ehPastor
      ? db.encaminhamento.count({ where: { celulaId: null, canceladoEm: null, pessoa: { igrejaId, optOutEm: null, status: { not: "membro" } } } })
      : 0,
  ]);

  const todos: GrupoMenu[] = [
    {
      titulo: "Pastor",
      itens: ehPastor
        ? [
            { href: "/dashboard", rotulo: "Dashboard", icone: "grafico" },
            { href: "/pessoas", rotulo: "Membros e visitantes", icone: "pessoas" },
            { href: "/sem-celula", rotulo: "Sem célula", icone: "casa", contador: semCelula },
            { href: "/saidas", rotulo: "Saídas", icone: "saida", contador: saidasNovas },
            { href: "/convites", rotulo: "Líderes e células", icone: "casa" },
            { href: "/equipe", rotulo: "Equipe e permissões", icone: "planilha" },
            { href: "/importacao", rotulo: "Importar membros", icone: "planilha" },
            { href: "/whatsapp", rotulo: "WhatsApp e IA", icone: "whatsapp", alerta: !whatsapp?.conectado, contador: conversasAguardando },
          ]
        : [],
    },
    {
      titulo: "Minhas células",
      itens: minhasCelulas.length && !ehPastor
        ? [{ href: "/", rotulo: "Início", icone: "grafico" as const }, ...minhasCelulas.map((c) => ({ href: `/celulas/${c.id}`, rotulo: c.nome, icone: "casa" as const }))]
        : minhasCelulas.map((c) => ({ href: `/celulas/${c.id}`, rotulo: c.nome, icone: "casa" as const })),
    },
    {
      titulo: "Igreja",
      itens: [
        ...(pode(ator, "visitante:cadastrar") ? [{ href: "/visitantes/novo", rotulo: "Cadastrar visitante", icone: "mais" as const }] : []),
        ...(pode(ator, "financeiro:ver") ? [{ href: "/financeiro", rotulo: "Financeiro", icone: "dinheiro" as const }] : []),
      ],
    },
  ];
  const grupos = todos.filter((g) => g.itens.length > 0);

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <Menu grupos={grupos} nome={nome} sair={sair} />
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
