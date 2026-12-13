import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Ator } from "../acesso/pode";
import { processarParabens } from "../mensagens/aniversarios";
import { dbTeste, limparBanco } from "../teste/db";
import { cadastrarMembroPeloLider, CONSENTIMENTO_PADRAO } from "./cadastrarMembroPeloLider";
import { registrarPresenca } from "./presenca";

let igrejaId: string;
let celulaA: string;
let celulaB: string;
let liderA: Ator;

beforeEach(async () => {
  await limparBanco();
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  await dbTeste.mensagemModelo.create({ data: { igrejaId, chave: "parabens", texto: "Parabéns {nome}" } });
  const criar = async (nome: string) => (await dbTeste.celula.create({
    data: { igrejaId, nome, diaSemana: 3, horario: "20:00", liderNome: "L", liderTelefone: "11900000000" },
  })).id;
  celulaA = await criar("Colinas");
  celulaB = await criar("Esperança");
  liderA = { papeis: ["lider"], celulasLideradas: [celulaA] };
});
afterAll(() => dbTeste.$disconnect());

const membro = { nome: "Davi", telefone: "11987650010", nascimento: "14/12/1990" };

async function parabensEnviados() {
  const enviados: string[] = [];
  await processarParabens(igrejaId, new Date("2026-12-14T09:00:00-03:00"), {
    db: dbTeste, whatsapp: { async enviar(para) { enviados.push(para); } },
  });
  return enviados.length;
}

describe("cadastrarMembroPeloLider", () => {
  it("o consentimento vem marcado por padrão no formulário", () => {
    expect(CONSENTIMENTO_PADRAO).toBe(true);
  });

  it("membro cadastrado pelo líder entra na célula com consentimento ativo", async () => {
    expect(await cadastrarMembroPeloLider(liderA, "usuario-lider-a", celulaA, { ...membro, consentimento: true }, dbTeste)).toEqual({ ok: true });

    expect(await registrarPresenca(liderA, { celulaId: celulaA, data: "2026-12-16", presentes: [] }, dbTeste))
      .toEqual({ ok: true, presentes: 0, faltas: 1 });
    expect(await parabensEnviados()).toBe(1);
  });

  it("se o líder desmarcar o aceite, a pessoa entra na célula mas não recebe mensagens", async () => {
    await cadastrarMembroPeloLider(liderA, "usuario-lider-a", celulaA, { ...membro, consentimento: false }, dbTeste);
    expect(await parabensEnviados()).toBe(0);
  });

  it("líder não cadastra membro na célula de outro líder", async () => {
    expect(await cadastrarMembroPeloLider(liderA, "usuario-lider-a", celulaB, { ...membro, consentimento: true }, dbTeste))
      .toEqual({ ok: false, erro: "sem_permissao" });
  });

  it("recusa telefone inválido", async () => {
    expect(await cadastrarMembroPeloLider(liderA, "u", celulaA, { ...membro, telefone: "1", consentimento: true }, dbTeste))
      .toEqual({ ok: false, erro: "telefone_invalido" });
  });
});
