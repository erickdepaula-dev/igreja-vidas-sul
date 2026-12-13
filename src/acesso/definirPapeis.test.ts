import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { dbTeste, limparBanco } from "../teste/db";
import { carregarAtor, definirPapeis, historicoPermissoes } from "./definirPapeis";
import { pode } from "./pode";

let igrejaId: string;
let pastor: string;
let joao: string;

async function usuario(nome: string, papeis: ("pastor" | "diacono" | "lider")[] = []) {
  const u = await dbTeste.usuario.create({
    data: { igrejaId, nome, email: `${nome.toLowerCase()}@teste.dev`, papeis: { create: papeis.map((papel) => ({ papel })) } },
  });
  return u.id;
}

beforeEach(async () => {
  await limparBanco();
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  pastor = await usuario("Pastor", ["pastor"]);
  joao = await usuario("Joao", ["lider"]);
});
afterAll(() => dbTeste.$disconnect());

describe("definirPapeis", () => {
  it("pastor dá ao líder o papel de financeiro e isso vale na hora", async () => {
    const r = await definirPapeis(pastor, joao, ["lider", "financeiro_ver"], dbTeste);

    expect(r).toEqual({ ok: true });
    expect(pode(await carregarAtor(joao, dbTeste), "financeiro:ver")).toBe(true);
  });

  it("registra no histórico quem mudou, o que entrou e o que saiu", async () => {
    await definirPapeis(pastor, joao, ["diacono"], dbTeste);

    const [registro] = await historicoPermissoes(joao, dbTeste);
    expect(registro).toMatchObject({ atorId: pastor, concedidos: ["diacono"], removidos: ["lider"] });
  });

  it("quem não é pastor não altera permissões", async () => {
    const r = await definirPapeis(joao, joao, ["lider", "pastor"], dbTeste);

    expect(r).toEqual({ ok: false, erro: "sem_permissao" });
    expect(pode(await carregarAtor(joao, dbTeste), "dashboard:ver")).toBe(false);
  });

  it("não deixa a igreja ficar sem nenhum pastor", async () => {
    expect(await definirPapeis(pastor, pastor, ["diacono"], dbTeste)).toEqual({ ok: false, erro: "ultimo_pastor" });
  });

  it("pastor pode nomear outro pastor", async () => {
    await definirPapeis(pastor, joao, ["pastor"], dbTeste);
    expect(pode(await carregarAtor(joao, dbTeste), "permissoes:gerenciar")).toBe(true);
  });

  it("carregarAtor traz as células que o usuário lidera", async () => {
    const celula = await dbTeste.celula.create({
      data: { igrejaId, nome: "Paulista", latitude: 0, longitude: 0, diaSemana: 3, horario: "20:00", liderNome: "João", liderTelefone: "11911110000" },
    });
    await dbTeste.celulaLider.create({ data: { celulaId: celula.id, usuarioId: joao } });

    const ator = await carregarAtor(joao, dbTeste);
    expect(pode(ator, "celula:ver", celula.id)).toBe(true);
  });
});
