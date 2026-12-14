import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { carregarAtor } from "../acesso/definirPapeis";
import { dbTeste, limparBanco } from "../teste/db";
import { criarCelulaDoLider } from "./criarCelulaDoLider";

let usuarioId: string;
const dados = { nome: "Colinas", diaSemana: 3, horario: "20:00" };

beforeEach(async () => {
  await limparBanco();
  const igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  usuarioId = (await dbTeste.usuario.create({
    data: { igrejaId, nome: "João", email: "joao@x.com", telefone: "11911112222", papeis: { create: [{ papel: "lider" }] } },
  })).id;
});
afterAll(() => dbTeste.$disconnect());

describe("criarCelulaDoLider", () => {
  it("líder sem célula cria a própria e passa a liderá-la", async () => {
    const r = await criarCelulaDoLider(await carregarAtor(usuarioId, dbTeste), usuarioId, dados, dbTeste);
    expect(r.ok).toBe(true);
    const ator = await carregarAtor(usuarioId, dbTeste);
    expect(ator.celulasLideradas).toHaveLength(1);
    expect(await dbTeste.celula.findFirstOrThrow()).toMatchObject({ nome: "Colinas", liderNome: "João", liderTelefone: "11911112222", cep: null });

    expect(await criarCelulaDoLider(ator, usuarioId, dados, dbTeste)).toEqual({ ok: false, erro: "ja_tem_celula" });
  });

  it("recusa dados inválidos e quem não é líder", async () => {
    const lider = await carregarAtor(usuarioId, dbTeste);
    expect(await criarCelulaDoLider(lider, usuarioId, { ...dados, horario: "25:00" }, dbTeste)).toEqual({ ok: false, erro: "dados_invalidos" });
    expect(await criarCelulaDoLider(lider, usuarioId, { ...dados, nome: " " }, dbTeste)).toEqual({ ok: false, erro: "dados_invalidos" });
    expect(await criarCelulaDoLider({ papeis: ["diacono"], celulasLideradas: [] }, usuarioId, dados, dbTeste)).toEqual({ ok: false, erro: "sem_permissao" });
  });
});
