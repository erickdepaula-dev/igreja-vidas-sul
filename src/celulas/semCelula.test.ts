import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Ator } from "../acesso/pode";
import { dbTeste, limparBanco } from "../teste/db";
import { alertasSemRetorno } from "./alertaSemRetorno";
import { celulasParaVisitante, indicarCelula, visitantesSemCelula } from "./semCelula";

const pastor: Ator = { papeis: ["pastor"], celulasLideradas: [] };
let igrejaId: string;
let pessoaId: string;
let perto: string;
let longe: string;

beforeEach(async () => {
  await limparBanco();
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  const celula = (nome: string, lat: number) =>
    dbTeste.celula.create({ data: { igrejaId, nome, latitude: lat, longitude: -46.63, diaSemana: 3, horario: "20:00", liderNome: "L", liderTelefone: "11900000000" } });
  longe = (await celula("Longe", -23.7)).id;
  perto = (await celula("Perto", -23.56)).id;
  pessoaId = (await dbTeste.pessoa.create({ data: { igrejaId, nome: "Maria", telefone: "11987654321", latitude: -23.55, longitude: -46.63 } })).id;
  await dbTeste.encaminhamento.create({ data: { pessoaId, celulaId: null, criadoEm: new Date("2026-12-01T12:00:00Z") } });
});
afterAll(() => dbTeste.$disconnect());

describe("fila sem célula", () => {
  it("lista quem não foi encaminhado e sugere a célula mais perto primeiro", async () => {
    expect((await visitantesSemCelula(pastor, igrejaId, dbTeste))?.map((v) => v.nome)).toEqual(["Maria"]);
    expect((await celulasParaVisitante(pessoaId, igrejaId, dbTeste)).map((c) => c.id)).toEqual([perto, longe]);
  });

  it("indicar a célula tira da fila e o prazo de 72h começa agora", async () => {
    const agora = new Date("2026-12-10T12:00:00Z");
    expect(await indicarCelula(pastor, igrejaId, pessoaId, perto, agora, dbTeste)).toEqual({ ok: true });
    expect(await visitantesSemCelula(pastor, igrejaId, dbTeste)).toEqual([]);
    expect(await alertasSemRetorno(igrejaId, new Date("2026-12-11T12:00:00Z"), dbTeste)).toEqual([]);
    expect(await alertasSemRetorno(igrejaId, new Date("2026-12-14T12:00:00Z"), dbTeste)).toHaveLength(1);
  });

  it("só o pastor", async () => {
    const lider: Ator = { papeis: ["lider"], celulasLideradas: [perto] };
    expect(await visitantesSemCelula(lider, igrejaId, dbTeste)).toBeNull();
    expect(await indicarCelula(lider, igrejaId, pessoaId, perto, new Date(), dbTeste)).toEqual({ ok: false, erro: "sem_permissao" });
  });
});
