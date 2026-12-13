import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Ator } from "../acesso/pode";
import { receberMensagemWhatsApp } from "../mensagens/receberMensagemWhatsApp";
import { dbTeste, limparBanco } from "../teste/db";
import { marcarSaidasComoVistas, saidas } from "./saidas";

const pastor: Ator = { papeis: ["pastor"], celulasLideradas: [] };
let igrejaId: string;

beforeEach(async () => {
  await limparBanco();
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  const celulaId = (await dbTeste.celula.create({
    data: { igrejaId, nome: "Colinas", diaSemana: 3, horario: "20:00", liderNome: "João", liderTelefone: "11911110000" },
  })).id;
  const ana = await dbTeste.pessoa.create({
    data: { igrejaId, nome: "Ana", telefone: "11987650001", status: "membro", consentimentoEm: new Date() },
  });
  await dbTeste.celulaMembro.create({ data: { celulaId, pessoaId: ana.id } });
  await dbTeste.pessoa.create({ data: { igrejaId, nome: "Bia", telefone: "11987650002", consentimentoEm: new Date() } });
});
afterAll(() => dbTeste.$disconnect());

const sair = (de: string) => receberMensagemWhatsApp({ de, texto: "SAIR" }, { db: dbTeste });

describe("aba Saídas do pastor", () => {
  it("quem respondeu SAIR aparece para o pastor como nova, com célula e telefone", async () => {
    await sair("5511987650001");

    const r = await saidas(pastor, igrejaId, dbTeste);

    expect(r).toMatchObject({ ok: true, novas: 1, lista: [{ nome: "Ana", telefone: "(11) 98765-0001", celula: "Colinas", nova: true }] });
  });

  it("depois de vistas, deixam de contar como novas e continuam no histórico", async () => {
    await sair("5511987650001");
    await marcarSaidasComoVistas(pastor, igrejaId, dbTeste);
    await sair("5511987650002");

    const r = await saidas(pastor, igrejaId, dbTeste);

    expect(r.ok && r.novas).toBe(1);
    expect(r.ok && r.lista.map((s) => `${s.nome}:${s.nova}`)).toEqual(["Bia:true", "Ana:false"]);
  });

  it("só o pastor vê", async () => {
    const lider: Ator = { papeis: ["lider"], celulasLideradas: [] };
    expect(await saidas(lider, igrejaId, dbTeste)).toEqual({ ok: false, erro: "sem_permissao" });
  });
});
