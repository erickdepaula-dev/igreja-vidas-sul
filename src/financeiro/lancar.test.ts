import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Ator } from "../acesso/pode";
import { resumoDashboard } from "../dashboard/resumoDashboard";
import { dbTeste, limparBanco } from "../teste/db";
import { lancar } from "./lancamentos";

const pastor: Ator = { papeis: ["pastor"], celulasLideradas: [] };
let igrejaId: string;

beforeEach(async () => {
  await limparBanco();
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
});
afterAll(() => dbTeste.$disconnect());

const lancamento = (data: string) => ({ tipo: "oferta" as const, valor: "100,00", data, categoria: "", descricao: "" });

describe("lancar com data", () => {
  it("31/02 é recusado em vez de virar 03/03 e cair em março", async () => {
    expect(await lancar(pastor, igrejaId, "u", lancamento("2026-02-31"), dbTeste)).toEqual({ ok: false, erro: "data_invalida" });

    const marco = await resumoDashboard(pastor, igrejaId, "2026-03", dbTeste);
    expect(marco.ok && marco.financeiro.entradasCentavos).toBe(0);
  });

  it("data válida é gravada no dia certo", async () => {
    expect(await lancar(pastor, igrejaId, "u", lancamento("2026-02-28"), dbTeste)).toEqual({ ok: true });
    const fev = await resumoDashboard(pastor, igrejaId, "2026-02", dbTeste);
    expect(fev.ok && fev.financeiro.entradasCentavos).toBe(10_000);
  });
});
