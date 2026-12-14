import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Ator } from "../acesso/pode";
import { dbTeste, limparBanco } from "../teste/db";
import { cadastrosPendentes, completarCadastro, type DadosCadastro } from "./completarCadastro";

let igrejaId: string;
let celulaA: string;
let celulaB: string;
let ana: string;
let bruno: string;
let carla: string;
let lider: Ator;
const agora = new Date("2026-12-16T15:00:00Z");

async function membro(nome: string, telefone: string, celulaId: string) {
  const id = (await dbTeste.pessoa.create({ data: { igrejaId, nome, telefone, status: "membro" } })).id;
  await dbTeste.celulaMembro.create({ data: { celulaId, pessoaId: id } });
  return id;
}

beforeEach(async () => {
  await limparBanco();
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  const celula = async (nome: string) => (await dbTeste.celula.create({
    data: { igrejaId, nome, diaSemana: 3, horario: "20:00", liderNome: "L", liderTelefone: "11900000000" },
  })).id;
  celulaA = await celula("Colinas");
  celulaB = await celula("Esperança");
  ana = await membro("Ana", "11900000001", celulaA);
  bruno = await membro("Bruno", "11900000002", celulaA);
  carla = await membro("Carla", "11900000003", celulaB);
  lider = { papeis: ["lider"], celulasLideradas: [celulaA] };
});
afterAll(() => dbTeste.$disconnect());

const dados = (extra: Partial<DadosCadastro> = {}): DadosCadastro => ({ nascimento: "10/05/1990", batizado: "nao", batismo: "", conjuge: { tipo: "nenhum" }, ...extra });
const completar = (pessoaId: string, d = dados(), ator = lider) => completarCadastro(ator, celulaA, pessoaId, d, agora, dbTeste);

describe("completarCadastro", () => {
  it("salva nascimento e batismo e tira o membro da lista de pendentes", async () => {
    expect((await cadastrosPendentes(celulaA, dbTeste)).map((p) => p.nome)).toEqual(["Ana", "Bruno"]);

    expect(await completar(ana, dados({ batizado: "sim", batismo: "01/02/2010" }))).toEqual({ ok: true });

    const p = await dbTeste.pessoa.findUniqueOrThrow({ where: { id: ana } });
    expect(p.dataNascimento?.toISOString().slice(0, 10)).toBe("1990-05-10");
    expect([p.batizado, p.batismoEm?.toISOString().slice(0, 10)]).toEqual([true, "2010-02-01"]);
    expect((await cadastrosPendentes(celulaA, dbTeste)).map((x) => x.nome)).toEqual(["Bruno"]);
  });

  it("nascimento é obrigatório e não pode ser futuro", async () => {
    expect(await completar(ana, dados({ nascimento: "" }))).toEqual({ ok: false, erro: "nascimento_invalido" });
    expect(await completar(ana, dados({ nascimento: "01/01/2030" }))).toEqual({ ok: false, erro: "nascimento_invalido" });
    expect(await completar(ana, dados({ batizado: "sim", batismo: "31/02/2000" }))).toEqual({ ok: false, erro: "batismo_invalido" });
  });

  it("cônjuge da célula fica vinculado nos dois cadastros", async () => {
    await completar(ana, dados({ conjuge: { tipo: "pessoa", pessoaId: bruno } }));
    expect((await dbTeste.pessoa.findUniqueOrThrow({ where: { id: ana } })).conjugeId).toBe(bruno);
    expect((await dbTeste.pessoa.findUniqueOrThrow({ where: { id: bruno } })).conjugeId).toBe(ana);

    // Trocou para só o nome: desfaz o vínculo do outro lado.
    await completar(ana, dados({ conjuge: { tipo: "nome", nome: "Pedro" } }));
    const a = await dbTeste.pessoa.findUniqueOrThrow({ where: { id: ana } });
    expect([a.conjugeId, a.conjugeNome]).toEqual([null, "Pedro"]);
    expect((await dbTeste.pessoa.findUniqueOrThrow({ where: { id: bruno } })).conjugeId).toBeNull();
  });

  it("não aceita cônjuge de outra célula, a própria pessoa ou nome vazio", async () => {
    expect(await completar(ana, dados({ conjuge: { tipo: "pessoa", pessoaId: carla } }))).toEqual({ ok: false, erro: "conjuge_invalido" });
    expect(await completar(ana, dados({ conjuge: { tipo: "pessoa", pessoaId: ana } }))).toEqual({ ok: false, erro: "conjuge_invalido" });
    expect(await completar(ana, dados({ conjuge: { tipo: "nome", nome: " " } }))).toEqual({ ok: false, erro: "conjuge_invalido" });
  });

  it("líder não mexe em membro de outra célula", async () => {
    expect(await completar(carla)).toEqual({ ok: false, erro: "nao_encontrado" });
    expect(await completarCadastro({ papeis: ["lider"], celulasLideradas: [celulaB] }, celulaA, ana, dados(), agora, dbTeste))
      .toEqual({ ok: false, erro: "sem_permissao" });
  });
});

describe("batismo", () => {
  it("líder precisa dizer se é batizado; a data é opcional", async () => {
    expect(await completar(ana, dados({ batizado: "" }))).toEqual({ ok: false, erro: "batismo_invalido" });
    expect(await completar(ana, dados({ batizado: "sim" }))).toEqual({ ok: true });
    const p = await dbTeste.pessoa.findUniqueOrThrow({ where: { id: ana } });
    expect([p.batizado, p.batismoEm]).toEqual([true, null]);

    // "Não" apaga a data que houvesse.
    await completar(ana, dados({ batizado: "nao", batismo: "01/02/2010" }));
    const q = await dbTeste.pessoa.findUniqueOrThrow({ where: { id: ana } });
    expect([q.batizado, q.batismoEm]).toEqual([false, null]);
  });
});
