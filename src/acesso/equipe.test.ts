import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { dbTeste, limparBanco } from "../teste/db";
import { criarMembroEquipe, definirAtivo, emailParaLogin, tipoDoIdentificador, validarIdentificadores } from "./equipe";

let igrejaId: string;
let pastorId: string;
const senha = "senha-forte-123";

beforeEach(async () => {
  await limparBanco();
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  pastorId = (await dbTeste.usuario.create({
    data: { igrejaId, nome: "Pastor", email: "pastor@exemplo.com", usuario: "pastor", papeis: { create: [{ papel: "pastor" }] } },
  })).id;
});
afterAll(() => dbTeste.$disconnect());

describe("identificador de login", () => {
  it.each([
    ["erick@exemplo.com", "email", "erick@exemplo.com"],
    ["(11) 98765-4321", "telefone", "11987654321"],
    ["+55 11 98765-4321", "telefone", "11987654321"],
    ["Erick", "usuario", "erick"],
    ["joão.silva", "usuario", "joao.silva"],
  ])("%s → %s", (entrada, tipo, valor) => {
    expect(tipoDoIdentificador(entrada)).toEqual({ tipo, valor });
  });

  it.each(["", "ab", "erick silva", "x@", "123"])("rejeita %s", (entrada) => {
    expect(tipoDoIdentificador(entrada)).toBeNull();
  });
});

describe("equipe", () => {
  it("cria conta só com usuário e entra por usuário ou telefone", async () => {
    const r = await criarMembroEquipe(pastorId, { nome: "Erick", usuario: "Erick", telefone: "(11) 91111-2222", senha, papeis: ["diacono"] }, dbTeste);
    expect(r.ok).toBe(true);
    const email = await emailParaLogin("erick", dbTeste);
    expect(email).toMatch(/@sem-email\.vidassul\.invalid$/);
    expect(await emailParaLogin("11 91111-2222", dbTeste)).toBe(email);
  });

  it("não deixa repetir usuário (avisa que já existe), e-mail nem telefone", async () => {
    await criarMembroEquipe(pastorId, { nome: "Erick", usuario: "erick", email: "e@exemplo.com", telefone: "11911112222", senha, papeis: ["diacono"] }, dbTeste);
    const base = { nome: "Outro", senha, papeis: ["diacono" as const] };
    expect(await criarMembroEquipe(pastorId, { ...base, usuario: "ERICK" }, dbTeste)).toEqual({ ok: false, erro: "usuario_em_uso" });
    expect(await criarMembroEquipe(pastorId, { ...base, email: "E@exemplo.com" }, dbTeste)).toEqual({ ok: false, erro: "email_em_uso" });
    expect(await criarMembroEquipe(pastorId, { ...base, telefone: "(11) 91111-2222" }, dbTeste)).toEqual({ ok: false, erro: "telefone_em_uso" });
  });

  it("exige pelo menos uma forma de entrar", async () => {
    expect(await validarIdentificadores({}, dbTeste)).toEqual({ ok: false, erro: "sem_identificador" });
  });

  it("quem não é pastor não cria contas", async () => {
    const diacono = await dbTeste.usuario.create({ data: { igrejaId, nome: "D", email: "d@exemplo.com", papeis: { create: [{ papel: "diacono" }] } } });
    expect(await criarMembroEquipe(diacono.id, { nome: "X", usuario: "xx1", senha, papeis: ["diacono"] }, dbTeste)).toEqual({ ok: false, erro: "sem_permissao" });
  });

  it("conta sem acesso não entra; não dá para remover o último pastor nem a si mesmo", async () => {
    const r = await criarMembroEquipe(pastorId, { nome: "Ana", usuario: "ana", senha, papeis: ["financeiro_ver"] }, dbTeste);
    if (!r.ok) throw new Error("falhou");
    expect(await definirAtivo(pastorId, r.usuarioId, false, dbTeste)).toEqual({ ok: true });
    expect(await emailParaLogin("ana", dbTeste)).toBeNull();
    expect(await definirAtivo(pastorId, pastorId, false, dbTeste)).toEqual({ ok: false, erro: "proprio_acesso" });

    const outro = await criarMembroEquipe(pastorId, { nome: "P2", usuario: "pastor2", senha, papeis: ["pastor"] }, dbTeste);
    if (!outro.ok) throw new Error("falhou");
    expect(await definirAtivo(outro.usuarioId, pastorId, false, dbTeste)).toEqual({ ok: true });
    expect(await definirAtivo(pastorId, outro.usuarioId, false, dbTeste)).toEqual({ ok: false, erro: "sem_permissao" });
  });
});
