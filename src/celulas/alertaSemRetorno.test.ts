import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { dbTeste, limparBanco } from "../teste/db";
import { alertasSemRetorno } from "./alertaSemRetorno";

let igrejaId: string;
let celulaId: string;
let seq = 0;

async function encaminhado(nome: string, encaminhadoEm: string, extra: { status?: "novo" | "contatado"; semCelula?: boolean; cancelado?: boolean } = {}) {
  seq += 1;
  const p = await dbTeste.pessoa.create({
    data: { igrejaId, nome, telefone: `119200${String(seq).padStart(5, "0")}`, cep: "01001000", numero: "1", consentimentoEm: new Date(), status: extra.status ?? "novo" },
  });
  await dbTeste.encaminhamento.create({
    data: {
      pessoaId: p.id, celulaId: extra.semCelula ? null : celulaId, criadoEm: new Date(encaminhadoEm),
      canceladoEm: extra.cancelado ? new Date(encaminhadoEm) : null,
    },
  });
}

beforeEach(async () => {
  await limparBanco();
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  celulaId = (await dbTeste.celula.create({
    data: { igrejaId, nome: "Esperança", latitude: 0, longitude: 0, diaSemana: 3, horario: "20:00", liderNome: "João", liderTelefone: "11900000000" },
  })).id;
});
afterAll(() => dbTeste.$disconnect());

const agora = new Date("2026-12-13T12:00:00-03:00");

describe("alertasSemRetorno", () => {
  it("visitante encaminhado há mais de 72h ainda como 'novo' gera alerta para o pastor", async () => {
    await encaminhado("Maria", "2026-12-10T11:00:00-03:00"); // 73h

    expect(await alertasSemRetorno(igrejaId, agora, dbTeste)).toEqual([
      { nome: "Maria", celula: "Esperança", lider: "João", horasSemRetorno: 73 },
    ]);
  });

  it("até 72h ainda está no prazo", async () => {
    await encaminhado("Maria", "2026-12-10T12:00:00-03:00"); // exatamente 72h
    expect(await alertasSemRetorno(igrejaId, agora, dbTeste)).toEqual([]);
  });

  it("líder já atualizou o status: sem alerta", async () => {
    await encaminhado("Maria", "2026-12-01T12:00:00-03:00", { status: "contatado" });
    expect(await alertasSemRetorno(igrejaId, agora, dbTeste)).toEqual([]);
  });

  it("fila sem célula e encaminhamento cancelado (SAIR) não entram", async () => {
    await encaminhado("Sem célula", "2026-12-01T12:00:00-03:00", { semCelula: true });
    await encaminhado("Saiu", "2026-12-01T12:00:00-03:00", { cancelado: true });
    expect(await alertasSemRetorno(igrejaId, agora, dbTeste)).toEqual([]);
  });
});
