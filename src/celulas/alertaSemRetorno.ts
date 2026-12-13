import type { PrismaClient } from "../generated/prisma/client";

export const PRAZO_RETORNO_HORAS = 72;

export type AlertaSemRetorno = { nome: string; celula: string; lider: string; horasSemRetorno: number };

/** Visitantes encaminhados a uma célula há mais de 72h cujo status o líder não atualizou. */
export async function alertasSemRetorno(igrejaId: string, agora: Date, db: PrismaClient): Promise<AlertaSemRetorno[]> {
  const limite = new Date(agora.getTime() - PRAZO_RETORNO_HORAS * 3_600_000);
  const pendentes = await db.encaminhamento.findMany({
    where: {
      celulaId: { not: null }, canceladoEm: null, criadoEm: { lt: limite },
      pessoa: { igrejaId, status: "novo", optOutEm: null },
    },
    include: { pessoa: true, celula: true },
    orderBy: { criadoEm: "asc" },
  });
  return pendentes.map((e) => ({
    nome: e.pessoa.nome,
    celula: e.celula?.nome ?? "",
    lider: e.celula?.liderNome ?? "",
    horasSemRetorno: Math.floor((agora.getTime() - e.criadoEm.getTime()) / 3_600_000),
  }));
}
