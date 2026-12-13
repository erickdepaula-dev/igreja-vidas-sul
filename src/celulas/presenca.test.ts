import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Ator } from "../acesso/pode";
import { dbTeste, limparBanco } from "../teste/db";
import { alertasDeFalta, registrarPresenca } from "./presenca";

let igrejaId: string;
let celulaA: string;
let celulaB: string;
let ana: string;
let carlos: string;
let liderA: Ator;
const pastor: Ator = { papeis: ["pastor"], celulasLideradas: [] };

async function pessoa(nome: string, telefone: string) {
  return (await dbTeste.pessoa.create({
    data: { igrejaId, nome, telefone, cep: "01001000", numero: "1", consentimentoEm: new Date(), status: "membro" },
  })).id;
}
async function celula(nome: string) {
  return (await dbTeste.celula.create({
    data: { igrejaId, nome, latitude: 0, longitude: 0, diaSemana: 3, horario: "20:00", liderNome: "L", liderTelefone: "11900000000" },
  })).id;
}

beforeEach(async () => {
  await limparBanco();
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  celulaA = await celula("Colinas");
  celulaB = await celula("Esperança");
  ana = await pessoa("Ana", "11900000001");
  carlos = await pessoa("Carlos", "11900000002");
  await dbTeste.celulaMembro.createMany({ data: [{ celulaId: celulaA, pessoaId: ana }, { celulaId: celulaA, pessoaId: carlos }] });
  liderA = { papeis: ["lider"], celulasLideradas: [celulaA] };
});
afterAll(() => dbTeste.$disconnect());

const marcar = (ator: Ator, data: string, presentes: string[], celulaId = celulaA) =>
  registrarPresenca(ator, { celulaId, data, presentes }, dbTeste);

describe("registrarPresenca", () => {
  it("conta presentes e faltas entre os membros da célula", async () => {
    expect(await marcar(liderA, "2026-12-02", [ana])).toEqual({ ok: true, presentes: 1, faltas: 1 });
  });

  it("líder de outra célula não pode marcar", async () => {
    expect(await marcar(liderA, "2026-12-02", [], celulaB)).toEqual({ ok: false, erro: "sem_permissao" });
  });

  it("visitante presente conta como presença sem virar membro da célula", async () => {
    const visitante = await pessoa("Maria", "11900000003");

    expect(await marcar(liderA, "2026-12-02", [ana, carlos, visitante])).toEqual({ ok: true, presentes: 3, faltas: 0 });
    expect(await marcar(liderA, "2026-12-09", [ana, carlos])).toEqual({ ok: true, presentes: 2, faltas: 0 });
  });

  it("marcar de novo a mesma data substitui a marcação anterior", async () => {
    await marcar(liderA, "2026-12-02", []);
    expect(await marcar(liderA, "2026-12-02", [ana, carlos])).toEqual({ ok: true, presentes: 2, faltas: 0 });
    await marcar(liderA, "2026-12-09", []);

    expect(await alertasDeFalta({ celulaId: celulaA }, dbTeste)).toEqual([]);
  });
});

describe("alertasDeFalta", () => {
  it("uma falta não gera alerta", async () => {
    await marcar(liderA, "2026-12-02", [ana]);
    expect(await alertasDeFalta({ celulaId: celulaA }, dbTeste)).toEqual([]);
  });

  it("duas faltas seguidas geram alerta para o membro", async () => {
    await marcar(liderA, "2026-12-02", [ana]);
    await marcar(liderA, "2026-12-09", [ana]);

    expect(await alertasDeFalta({ celulaId: celulaA }, dbTeste)).toEqual([
      { pessoaId: carlos, nome: "Carlos", celula: "Colinas", ultimaPresenca: null },
    ]);
  });

  it("falta, presença, falta não gera alerta", async () => {
    await marcar(liderA, "2026-12-02", [ana]);
    await marcar(liderA, "2026-12-09", [ana, carlos]);
    await marcar(liderA, "2026-12-16", [ana]);

    expect(await alertasDeFalta({ celulaId: celulaA }, dbTeste)).toEqual([]);
  });

  it("o alerta some quando o membro volta", async () => {
    await marcar(liderA, "2026-12-02", [ana, carlos]);
    await marcar(liderA, "2026-12-09", [ana]);
    await marcar(liderA, "2026-12-16", [ana]);
    expect(await alertasDeFalta({ celulaId: celulaA }, dbTeste)).toEqual([
      { pessoaId: carlos, nome: "Carlos", celula: "Colinas", ultimaPresenca: "2026-12-02" },
    ]);

    await marcar(liderA, "2026-12-23", [ana, carlos]);
    expect(await alertasDeFalta({ celulaId: celulaA }, dbTeste)).toEqual([]);
  });

  it("sem célula informada (pastor), traz alertas de todas as células", async () => {
    const bia = await pessoa("Bia", "11900000004");
    await dbTeste.celulaMembro.create({ data: { celulaId: celulaB, pessoaId: bia } });
    for (const data of ["2026-12-02", "2026-12-09"]) {
      await marcar(liderA, data, [ana]);
      await marcar(pastor, data, [], celulaB);
    }

    const nomes = (await alertasDeFalta({}, dbTeste)).map((a) => `${a.nome}/${a.celula}`).sort();
    expect(nomes).toEqual(["Bia/Esperança", "Carlos/Colinas"]);
  });
});
