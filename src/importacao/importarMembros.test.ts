import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Ator } from "../acesso/pode";
import { resumoDashboard } from "../dashboard/resumoDashboard";
import { aniversariantesDoMes } from "../mensagens/aniversarios";
import { dbTeste, limparBanco } from "../teste/db";
import { confirmarImportacao, previsualizarImportacao } from "./importarMembros";

const pastor: Ator = { papeis: ["pastor"], celulasLideradas: [] };
let igrejaId: string;
let colinas: string;

beforeEach(async () => {
  await limparBanco();
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  colinas = (await dbTeste.celula.create({
    data: { igrejaId, nome: "Colinas", latitude: 0, longitude: 0, diaSemana: 3, horario: "20:00", liderNome: "L", liderTelefone: "11900000000" },
  })).id;
});
afterAll(() => dbTeste.$disconnect());

const totalMembros = async () => {
  const r = await resumoDashboard(pastor, igrejaId, "2026-12", dbTeste);
  return r.ok ? r.pessoas.totalMembros : -1;
};

const VALIDO = [
  "Nome;Telefone;Célula;Nascimento;Membro desde",
  "Ana Ribeiro;(11) 98765-0001;Colinas;14/12/1985;10/03/2020",
  "Carlos Mendes;11987650002;colinas;;",
].join("\n");

describe("previsualizarImportacao", () => {
  it("mostra o que será criado sem gravar nada", async () => {
    const r = await previsualizarImportacao(pastor, igrejaId, VALIDO, dbTeste);

    expect(r).toEqual({
      ok: true,
      linhas: [
        { linha: 2, nome: "Ana Ribeiro", acao: "criar", celula: "Colinas" },
        { linha: 3, nome: "Carlos Mendes", acao: "criar", celula: "Colinas" },
      ],
      erros: [],
    });
    expect(await totalMembros()).toBe(0);
  });

  it("aponta os erros pela linha da planilha", async () => {
    const csv = [
      "nome,telefone,celula,nascimento,membro desde",
      ",11987650001,Colinas,,",
      "Bia,123,Colinas,,",
      "Caio,11987650003,Inexistente,,",
      "Davi,11987650004,,31/02/1990,",
      "Eva,11987650005,Colinas,,",
      "Eva de novo,(11) 98765-0005,Colinas,,",
    ].join("\n");

    const r = await previsualizarImportacao(pastor, igrejaId, csv, dbTeste);

    expect(r.ok && r.erros).toEqual([
      { linha: 2, erro: "Nome vazio" },
      { linha: 3, erro: "Telefone inválido" },
      { linha: 4, erro: "Célula \"Inexistente\" não encontrada" },
      { linha: 5, erro: "Data de nascimento inválida" },
      { linha: 7, erro: "Telefone repetido na planilha (linha 6)" },
    ]);
  });

  it("aceita aspas, vírgula dentro do campo e BOM do Excel", async () => {
    const csv = "﻿Nome,Telefone,Célula\n\"Souza, Maria\",11987650001,Colinas\n";
    const r = await previsualizarImportacao(pastor, igrejaId, csv, dbTeste);

    expect(r.ok && r.linhas.map((l) => l.nome)).toEqual(["Souza, Maria"]);
  });

  it("cabeçalho sem as colunas obrigatórias é recusado", async () => {
    expect(await previsualizarImportacao(pastor, igrejaId, "Nome;Email\nAna;a@x", dbTeste))
      .toEqual({ ok: false, erro: "Colunas obrigatórias: Nome, Telefone" });
  });

  it("só o pastor importa", async () => {
    const lider: Ator = { papeis: ["lider"], celulasLideradas: [colinas] };
    expect(await previsualizarImportacao(lider, igrejaId, VALIDO, dbTeste)).toEqual({ ok: false, erro: "Sem permissão" });
  });
});

describe("confirmarImportacao", () => {
  it("grava os membros e os liga à célula", async () => {
    expect(await confirmarImportacao(pastor, igrejaId, VALIDO, dbTeste)).toEqual({ ok: true, criados: 2, atualizados: 0 });

    expect(await totalMembros()).toBe(2);
    const aniversariantes = await aniversariantesDoMes(igrejaId, { mes: "2026-12", celulaId: colinas }, dbTeste);
    expect(aniversariantes.map((a) => `${a.nome} ${a.dia}`)).toEqual(["Ana Ribeiro 14"]);
  });

  it("com qualquer erro, não grava nada", async () => {
    const csv = `${VALIDO}\nZé;123;Colinas;;`;

    expect(await confirmarImportacao(pastor, igrejaId, csv, dbTeste)).toEqual({ ok: false, erro: "A planilha tem 1 erro(s); corrija e confira de novo" });
    expect(await totalMembros()).toBe(0);
  });

  it("telefone de quem já é visitante vira membro, sem duplicar a pessoa", async () => {
    await dbTeste.pessoa.create({
      data: { igrejaId, nome: "Ana R.", telefone: "11987650001", cep: "01001000", numero: "1", consentimentoEm: new Date() },
    });

    expect((await previsualizarImportacao(pastor, igrejaId, VALIDO, dbTeste)).ok).toBe(true);
    expect(await confirmarImportacao(pastor, igrejaId, VALIDO, dbTeste)).toEqual({ ok: true, criados: 1, atualizados: 1 });
    expect(await totalMembros()).toBe(2);
  });
});
