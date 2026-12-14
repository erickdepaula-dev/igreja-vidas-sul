import type { PrismaClient } from "../generated/prisma/client";
import type { StatusPessoa } from "../generated/prisma/enums";

export type VisitanteEncaminhado = { pessoaId: string; nome: string; telefone: string; distanciaKm: number | null; status: StatusPessoa; encaminhadoEm: Date };

/** Visitantes ativos encaminhados à célula (painel do líder). Cancelados e opt-out ficam de fora. */
export async function visitantesEncaminhados(celulaId: string, db: PrismaClient): Promise<VisitanteEncaminhado[]> {
  const lista = await db.encaminhamento.findMany({
    where: { celulaId, canceladoEm: null, pessoa: { optOutEm: null } },
    include: { pessoa: true },
    orderBy: { criadoEm: "desc" },
  });
  return lista.map((e) => ({
    pessoaId: e.pessoaId, nome: e.pessoa.nome, telefone: e.pessoa.telefone, distanciaKm: e.distanciaKm,
    status: e.pessoa.status, encaminhadoEm: e.criadoEm,
  }));
}
