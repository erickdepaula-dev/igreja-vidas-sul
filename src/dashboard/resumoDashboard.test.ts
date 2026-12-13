import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Ator } from "../acesso/pode";
import { dbTeste, limparBanco } from "../teste/db";
import { resumoDashboard } from "./resumoDashboard";

const pastor: Ator = { papeis: ["pastor"], celulasLideradas: [] };
let igrejaId: string;
let seq = 0;

async function pessoa(extra: { status?: "novo" | "membro"; membroDesde?: string } = {}) {
  seq += 1;
  return (await dbTeste.pessoa.create({
    data: {
      igrejaId, nome: `P${seq}`, telefone: `119000${String(seq).padStart(5, "0")}`, cep: "01001000", numero: "1",
      consentimentoEm: new Date(), status: extra.status ?? "novo",
      membroDesde: extra.membroDesde ? new Date(`${extra.membroDesde}T00:00:00Z`) : null,
    },
  })).id;
}
const visita = (pessoaId: string, em: string) =>
  dbTeste.visita.create({ data: { igrejaId, pessoaId, registradaPorId: "d", em: new Date(em) } });
const lancar = (tipo: "dizimo" | "oferta" | "despesa", valorCentavos: number, data: string) =>
  dbTeste.lancamentoFinanceiro.create({
    data: { igrejaId, tipo, valorCentavos, data: new Date(`${data}T00:00:00Z`), criadoPorId: "t" },
  });

beforeEach(async () => {
  await limparBanco();
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
});
afterAll(() => dbTeste.$disconnect());

describe("resumoDashboard", () => {
  it("financeiro: soma o mês inteiro em centavos e exclui o 1º dia do mês seguinte", async () => {
    await lancar("dizimo", 1_000_050, "2026-12-01");
    await lancar("dizimo", 25, "2026-12-31");
    await lancar("oferta", 3_520_00, "2026-12-15");
    await lancar("despesa", 1_103_500, "2026-12-20");
    await lancar("dizimo", 999_999, "2027-01-01");
    await lancar("dizimo", 999_999, "2026-11-30");

    const r = await resumoDashboard(pastor, igrejaId, "2026-12", dbTeste);

    expect(r).toMatchObject({
      ok: true,
      financeiro: { dizimosCentavos: 1_000_075, ofertasCentavos: 352_000, entradasCentavos: 1_352_075, saidasCentavos: 1_103_500, saldoCentavos: 248_575 },
    });
  });

  it("visitantes: conta pessoas distintas pelo horário de Brasília nas bordas do mês", async () => {
    const a = await pessoa();
    const b = await pessoa();
    const c = await pessoa();
    const d = await pessoa();
    await visita(a, "2026-12-01T00:00:00-03:00"); // dentro (primeiro instante)
    await visita(a, "2026-12-10T10:00:00-03:00"); // mesma pessoa: conta uma vez
    await visita(b, "2026-12-31T23:59:59-03:00"); // dentro (já é 1º/jan em UTC)
    await visita(c, "2026-11-30T23:59:59-03:00"); // fora
    await visita(d, "2027-01-01T00:00:00-03:00"); // fora

    const r = await resumoDashboard(pastor, igrejaId, "2026-12", dbTeste);

    expect(r).toMatchObject({ ok: true, pessoas: { visitantes: 2 } });
  });

  it("membros: novos no mês, total ao fim do mês e visitantes do mês que já viraram membros", async () => {
    await pessoa({ status: "membro", membroDesde: "2025-03-10" });
    const convertida = await pessoa({ status: "membro", membroDesde: "2026-12-20" });
    await visita(convertida, "2026-12-06T19:00:00-03:00");
    const visitante = await pessoa();
    await visita(visitante, "2026-12-06T19:00:00-03:00");
    await pessoa({ status: "membro", membroDesde: "2027-01-05" }); // depois do mês: não conta

    const r = await resumoDashboard(pastor, igrejaId, "2026-12", dbTeste);

    expect(r).toMatchObject({ ok: true, pessoas: { visitantes: 2, convertidos: 1, novosMembros: 1, totalMembros: 2 } });
  });

  it("só o pastor vê o dashboard", async () => {
    const tesoureiro: Ator = { papeis: ["financeiro_lancar"], celulasLideradas: [] };
    expect(await resumoDashboard(tesoureiro, igrejaId, "2026-12", dbTeste)).toEqual({ ok: false, erro: "sem_permissao" });
  });

  it.each(["2026-13", "dez/2026", "2026-1"])("mês inválido '%s' é recusado", async (mes) => {
    expect(await resumoDashboard(pastor, igrejaId, mes, dbTeste)).toEqual({ ok: false, erro: "mes_invalido" });
  });
});
