import type { ReactNode } from "react";
import { pode } from "@/acesso/pode";
import { sair } from "@/componentes/acoesSessao";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { Menu, type GrupoMenu } from "./Menu";

/** Painel logado: menu lateral (desktop) ou barra de atalhos embaixo + folha "Mais" (celular). Cada grupo aparece só para quem pode. */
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
            { href: "/dashboard", rotulo: "Dashboard", icone: "grafico", atalho: true },
            { href: "/pessoas", rotulo: "Membros e visitantes", curto: "Pessoas", icone: "pessoas", atalho: true },
            { href: "/sem-celula", rotulo: "Sem célula", icone: "fila", contador: semCelula },
            { href: "/saidas", rotulo: "Saídas", icone: "saida", contador: saidasNovas },
            { href: "/convites", rotulo: "Líderes e células", icone: "convite" },
            { href: "/equipe", rotulo: "Equipe e permissões", icone: "escudo" },
            { href: "/importacao", rotulo: "Importar membros", icone: "importar" },
            { href: "/whatsapp", rotulo: "WhatsApp e IA", curto: "WhatsApp", icone: "whatsapp", alerta: !whatsapp?.conectado, contador: conversasAguardando, atalho: true },
          ]
        : [],
    },
    {
      titulo: "Minhas células",
      itens: minhasCelulas.length && !ehPastor
        ? [{ href: "/", rotulo: "Início", icone: "grafico" as const, atalho: true }, ...minhasCelulas.map((c) => ({ href: `/celulas/${c.id}`, rotulo: c.nome, icone: "casa" as const, atalho: true }))]
        : minhasCelulas.map((c) => ({ href: `/celulas/${c.id}`, rotulo: c.nome, icone: "casa" as const })),
    },
    {
      titulo: "Igreja",
      itens: [
        ...(pode(ator, "visitante:cadastrar") ? [{ href: "/visitantes/novo", rotulo: "Cadastrar visitante", curto: "Visitante", icone: "mais" as const, atalho: !ehPastor }] : []),
        ...(pode(ator, "financeiro:ver") ? [{ href: "/financeiro", rotulo: "Financeiro", icone: "dinheiro" as const, atalho: !ehPastor }] : []),
      ],
    },
  ];
  const grupos = todos.filter((g) => g.itens.length > 0);

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <Menu grupos={grupos} nome={nome} sair={sair} />
      {/* No celular, espaço para a barra de atalhos fixa embaixo. */}
      <div className="flex min-w-0 flex-1 flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">{children}</div>
    </div>
  );
}
