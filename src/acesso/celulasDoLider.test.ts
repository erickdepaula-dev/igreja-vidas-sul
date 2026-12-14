import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { dbTeste, limparBanco } from "../teste/db";
import { carregarAtor } from "./definirPapeis";
import { definirCelulasDoLider } from "./celulasDoLider";

let igrejaId: string;
let pastor: string;
let joao: string;
let maria: string;
let colinas: string;
let esperanca: string;

const usuario = async (nome: string, papel: "pastor" | "lider" | "diacono", telefone?: string) => (await dbTeste.usuario.create({
  data: { igrejaId, nome, email: `${nome}@x.com`, telefone, papeis: { create: [{ papel }] } },
})).id;
const celula = async (nome: string) => (await dbTeste.celula.create({
  data: { igrejaId, nome, diaSemana: 3, horario: "20:00", liderNome: "Antigo", liderTelefone: "11900000000" },
})).id;

beforeEach(async () => {
  await limparBanco();
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  pastor = await usuario("Pastor", "pastor");
  joao = await usuario("João", "lider", "11911111111");
  maria = await usuario("Maria", "lider", "11922222222");
  colinas = await celula("Colinas");
  esperanca = await celula("Esperança");
});
afterAll(() => dbTeste.$disconnect());

describe("definirCelulasDoLider", () => {
  it("liga e desliga células; o líder passa a ver só as dele", async () => {
    expect(await definirCelulasDoLider(pastor, joao, [colinas, esperanca], dbTeste)).toEqual({ ok: true });
    expect([...(await carregarAtor(joao, dbTeste)).celulasLideradas].sort()).toEqual([colinas, esperanca].sort());

    await definirCelulasDoLider(pastor, joao, [esperanca], dbTeste);
    expect((await carregarAtor(joao, dbTeste)).celulasLideradas).toEqual([esperanca]);
  });

  it("célula com dois líderes mostra os dois nomes", async () => {
    await definirCelulasDoLider(pastor, joao, [colinas], dbTeste);
    expect(await dbTeste.celula.findUniqueOrThrow({ where: { id: colinas } })).toMatchObject({ liderNome: "João", liderTelefone: "11911111111" });
    await definirCelulasDoLider(pastor, maria, [colinas], dbTeste);
    expect((await dbTeste.celula.findUniqueOrThrow({ where: { id: colinas } })).liderNome).toBe("João e Maria");
    await definirCelulasDoLider(pastor, joao, [], dbTeste);
    expect(await dbTeste.celula.findUniqueOrThrow({ where: { id: colinas } })).toMatchObject({ liderNome: "Maria", liderTelefone: "11922222222" });
  });

  it("só o pastor liga; só líder recebe célula; célula de outra igreja é recusada", async () => {
    expect(await definirCelulasDoLider(joao, maria, [colinas], dbTeste)).toEqual({ ok: false, erro: "sem_permissao" });
    const diacono = await usuario("Diácono", "diacono");
    expect(await definirCelulasDoLider(pastor, diacono, [colinas], dbTeste)).toEqual({ ok: false, erro: "nao_e_lider" });
    const outra = (await dbTeste.igreja.create({ data: { nome: "Outra" } })).id;
    const deFora = (await dbTeste.celula.create({ data: { igrejaId: outra, nome: "X", diaSemana: 1, horario: "20:00", liderNome: "", liderTelefone: "" } })).id;
    expect(await definirCelulasDoLider(pastor, joao, [deFora], dbTeste)).toEqual({ ok: false, erro: "celula_invalida" });
  });
});
