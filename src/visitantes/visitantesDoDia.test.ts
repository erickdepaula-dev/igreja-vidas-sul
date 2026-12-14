import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { dbTeste, limparBanco } from "../teste/db";
import { visitantesDoDia } from "./visitantesDoDia";

let igrejaId: string;
const diacono = { papeis: ["diacono" as const], celulasLideradas: [] };
// 14/12/2026 às 21h em Brasília (00h UTC do dia 15).
const agora = new Date("2026-12-15T00:00:00Z");

beforeEach(async () => {
  await limparBanco();
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
});
afterAll(() => dbTeste.$disconnect());

async function visita(nome: string, telefone: string, em: string[]) {
  const p = await dbTeste.pessoa.create({ data: { igrejaId, nome, telefone } });
  for (const e of em) await dbTeste.visita.create({ data: { igrejaId, pessoaId: p.id, registradaPorId: "x", em: new Date(e) } });
}

describe("visitantesDoDia", () => {
  it("só as visitas de hoje no horário de Brasília, contando quem voltou", async () => {
    await visita("Ana", "11900000001", ["2026-12-14T22:30:00Z"]); // 19h30 de hoje
    await visita("Beto", "11900000002", ["2026-12-07T22:00:00Z", "2026-12-14T03:30:00Z"]); // 00h30 de hoje; já veio antes
    await visita("Caio", "11900000003", ["2026-12-14T02:00:00Z"]); // 23h de ontem

    const r = await visitantesDoDia(diacono, igrejaId, agora, dbTeste);
    expect(r?.map((v) => [v.nome, v.vezes])).toEqual([["Ana", 1], ["Beto", 2]]);
  });

  it("líder não vê", async () => {
    expect(await visitantesDoDia({ papeis: ["lider"], celulasLideradas: [] }, igrejaId, agora, dbTeste)).toBeNull();
  });
});
