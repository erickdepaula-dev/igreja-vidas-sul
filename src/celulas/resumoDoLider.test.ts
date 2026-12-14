import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { dbTeste, limparBanco } from "../teste/db";
import { resumoDoLider, ultimoEncontro } from "./resumoDoLider";

let igrejaId: string;
let celulaId: string;
let ana: string;

// 16/12/2026 é quarta-feira; a célula é toda quarta às 20:00 (horário de Brasília, UTC-3).
const quartaMeioDia = new Date("2026-12-16T15:00:00Z");
const quartaNoite = new Date("2026-12-16T23:30:00Z");

beforeEach(async () => {
  await limparBanco();
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  celulaId = (await dbTeste.celula.create({
    data: { igrejaId, nome: "Colinas", diaSemana: 3, horario: "20:00", liderNome: "L", liderTelefone: "11900000000" },
  })).id;
  ana = (await dbTeste.pessoa.create({
    data: { igrejaId, nome: "Ana", telefone: "11900000001", cep: "01001000", numero: "1", status: "membro" },
  })).id;
  await dbTeste.celulaMembro.create({ data: { celulaId, pessoaId: ana } });
});
afterAll(() => dbTeste.$disconnect());

describe("ultimoEncontro", () => {
  it("volta até o dia da semana da célula", () => {
    expect(ultimoEncontro("2026-12-14", 3)).toBe("2026-12-09");
    expect(ultimoEncontro("2026-12-16", 3)).toBe("2026-12-16");
  });
});

describe("resumoDoLider", () => {
  it("antes do horário, o encontro de hoje é o próximo e a pendência é o da semana passada", async () => {
    const [r] = await resumoDoLider(igrejaId, [celulaId], quartaMeioDia, dbTeste);
    expect(r).toMatchObject({ proximoEncontro: "2026-12-16", presencaPendente: "2026-12-09", semEndereco: true, membros: 1, semAceite: 1 });
    expect(r?.cadastrosPendentes.map((p) => p.nome)).toEqual(["Ana"]);
  });

  it("depois do horário, o encontro de hoje fica pendente até lançar a presença", async () => {
    expect((await resumoDoLider(igrejaId, [celulaId], quartaNoite, dbTeste))[0]).toMatchObject({ proximoEncontro: "2026-12-23", presencaPendente: "2026-12-16" });

    await dbTeste.encontro.create({ data: { celulaId, data: new Date("2026-12-16T00:00:00Z") } });
    expect((await resumoDoLider(igrejaId, [celulaId], quartaNoite, dbTeste))[0]?.presencaPendente).toBeNull();
  });

  it("lista visitantes novos com as horas que faltam para o alerta de 72h, mais urgente primeiro", async () => {
    const visitante = async (nome: string, telefone: string, criadoEm: Date, status: "novo" | "contatado" = "novo") => {
      const p = await dbTeste.pessoa.create({ data: { igrejaId, nome, telefone, cep: "01001000", numero: "2", status } });
      await dbTeste.encaminhamento.create({ data: { pessoaId: p.id, celulaId, criadoEm } });
    };
    await visitante("Bia", "11900000002", new Date("2026-12-16T09:00:00Z"));
    await visitante("Caio", "11900000003", new Date("2026-12-14T15:00:00Z"));
    await visitante("Duda", "11900000004", new Date("2026-12-14T15:00:00Z"), "contatado");

    const [r] = await resumoDoLider(igrejaId, [celulaId], quartaMeioDia, dbTeste);
    expect(r?.visitantesNovos.map((v) => [v.nome, v.horasRestantes])).toEqual([["Caio", 24], ["Bia", 66]]);
    expect(r?.emAcompanhamento).toBe(3);
  });

  it("não mostra célula de outra igreja", async () => {
    const outra = (await dbTeste.igreja.create({ data: { nome: "Outra" } })).id;
    expect(await resumoDoLider(outra, [celulaId], quartaMeioDia, dbTeste)).toEqual([]);
  });
});
