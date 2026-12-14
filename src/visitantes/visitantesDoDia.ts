import type { PrismaClient } from "../generated/prisma/client";
import { pode, type Ator } from "../acesso/pode";
import { FUSO_IGREJA, instanteLocal, partesNoFuso } from "../dominio/janelaDeEnvio";

export type VisitanteDoDia = { visitaId: string; pessoaId: string; nome: string; telefone: string; em: Date; vezes: number };

/** Visitas registradas hoje (fuso da igreja), mais recentes primeiro. `vezes`: total de visitas da pessoa. */
export async function visitantesDoDia(ator: Ator, igrejaId: string, agora: Date, db: PrismaClient): Promise<VisitanteDoDia[] | null> {
  if (!pode(ator, "visitante:ver_do_dia")) return null;
  const p = partesNoFuso(agora, FUSO_IGREJA);
  const inicio = instanteLocal(p.ano, p.mes, p.dia, 0, FUSO_IGREJA);
  const fim = new Date(inicio.getTime() + 24 * 3_600_000);
  const visitas = await db.visita.findMany({
    where: { igrejaId, em: { gte: inicio, lt: fim } },
    include: { pessoa: { include: { _count: { select: { visitas: true } } } } },
    orderBy: { em: "desc" },
  });
  return visitas.map((v) => ({
    visitaId: v.id, pessoaId: v.pessoaId, nome: v.pessoa.nome, telefone: v.pessoa.telefone, em: v.em, vezes: v.pessoa._count.visitas,
  }));
}
