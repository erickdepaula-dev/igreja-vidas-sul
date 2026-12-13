import type { PrismaClient } from "../generated/prisma/client";
import { pode, type Ator } from "../acesso/pode";
import { FUSO_IGREJA, instanteLocal } from "../dominio/janelaDeEnvio";

export type ResumoDashboard = {
  ok: true;
  mes: string;
  financeiro: {
    dizimosCentavos: number;
    ofertasCentavos: number;
    entradasCentavos: number;
    saidasCentavos: number;
    saldoCentavos: number;
  };
  pessoas: { visitantes: number; convertidos: number; novosMembros: number; totalMembros: number };
};

export type ResultadoDashboard = ResumoDashboard | { ok: false; erro: "sem_permissao" | "mes_invalido" };

/** "2026-12" → limites [início, início do mês seguinte), em dia (UTC) e em instante (fuso da igreja). */
function limitesDoMes(mes: string) {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(mes);
  if (!m) return null;
  const ano = Number(m[1]);
  const num = Number(m[2]);
  const [anoSeg, mesSeg] = num === 12 ? [ano + 1, 1] : [ano, num + 1];
  return {
    diaInicio: new Date(Date.UTC(ano, num - 1, 1)),
    diaFim: new Date(Date.UTC(anoSeg, mesSeg - 1, 1)),
    instanteInicio: instanteLocal(ano, num, 1, 0, FUSO_IGREJA),
    instanteFim: instanteLocal(anoSeg, mesSeg, 1, 0, FUSO_IGREJA),
  };
}

export async function resumoDashboard(
  ator: Ator,
  igrejaId: string,
  mes: string,
  db: PrismaClient,
): Promise<ResultadoDashboard> {
  if (!pode(ator, "dashboard:ver")) return { ok: false, erro: "sem_permissao" };
  const lim = limitesDoMes(mes);
  if (!lim) return { ok: false, erro: "mes_invalido" };

  const noMes = { gte: lim.diaInicio, lt: lim.diaFim };

  const [somas, visitasDoMes, novosMembros, totalMembros] = await Promise.all([
    db.lancamentoFinanceiro.groupBy({
      by: ["tipo"],
      where: { igrejaId, data: noMes },
      _sum: { valorCentavos: true },
    }),
    db.visita.findMany({
      where: { igrejaId, em: { gte: lim.instanteInicio, lt: lim.instanteFim } },
      distinct: ["pessoaId"],
      select: { pessoa: { select: { status: true } } },
    }),
    db.pessoa.count({ where: { igrejaId, status: "membro", membroDesde: noMes } }),
    db.pessoa.count({
      where: { igrejaId, status: "membro", OR: [{ membroDesde: null }, { membroDesde: { lt: lim.diaFim } }] },
    }),
  ]);

  const soma = (tipo: "dizimo" | "oferta" | "despesa") =>
    somas.find((s) => s.tipo === tipo)?._sum.valorCentavos ?? 0;
  const dizimos = soma("dizimo");
  const ofertas = soma("oferta");
  const saidas = soma("despesa");

  return {
    ok: true,
    mes,
    financeiro: {
      dizimosCentavos: dizimos,
      ofertasCentavos: ofertas,
      entradasCentavos: dizimos + ofertas,
      saidasCentavos: saidas,
      saldoCentavos: dizimos + ofertas - saidas,
    },
    pessoas: {
      visitantes: visitasDoMes.length,
      convertidos: visitasDoMes.filter((v) => v.pessoa.status === "membro").length,
      novosMembros,
      totalMembros,
    },
  };
}
