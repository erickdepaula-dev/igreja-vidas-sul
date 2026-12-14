import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Ator } from "../acesso/pode";
import { registrarPresenca } from "../celulas/presenca";
import { dbTeste, limparBanco } from "../teste/db";
import { calcularFrequencia, editarPessoa, fichaPessoa, listarPessoas } from "./pessoas";

const pastor: Ator = { papeis: ["pastor"], celulasLideradas: [] };
const d = (s: string) => new Date(`${s}T00:00:00Z`);
let igrejaId: string;
let celulaId: string;
let outraId: string;
let ana: string;
let beto: string;

beforeEach(async () => {
  await limparBanco();
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  const celula = (nome: string) =>
    dbTeste.celula.create({ data: { igrejaId, nome, diaSemana: 3, horario: "20:00", liderNome: "João", liderTelefone: "11911110000" } });
  celulaId = (await celula("Paulista")).id;
  outraId = (await celula("Centro")).id;
  const membro = (nome: string, telefone: string) =>
    dbTeste.pessoa.create({ data: { igrejaId, nome, telefone, status: "membro", celulas: { create: { celulaId } } } });
  ana = (await membro("Ana", "11900000001")).id;
  beto = (await membro("Beto", "11900000002")).id;
  await dbTeste.pessoa.create({ data: { igrejaId, nome: "Caio", telefone: "11900000003" } });
  const lider: Ator = { papeis: ["pastor"], celulasLideradas: [] };
  // Ana veio às duas; Beto faltou às duas últimas.
  await registrarPresenca(lider, { celulaId, data: "2026-12-02", presentes: [ana, beto] }, dbTeste);
  await registrarPresenca(lider, { celulaId, data: "2026-12-09", presentes: [ana] }, dbTeste);
  await registrarPresenca(lider, { celulaId, data: "2026-12-16", presentes: [ana] }, dbTeste);
});
afterAll(() => dbTeste.$disconnect());

describe("calcularFrequencia", () => {
  it("conta presenças recentes, faltas seguidas e a última presença", () => {
    expect(calcularFrequencia([
      { data: d("2026-12-16"), presente: false },
      { data: d("2026-12-02"), presente: true },
      { data: d("2026-12-09"), presente: false },
    ])).toEqual({ presentes: 1, registrados: 3, faltasSeguidas: 2, ultimaPresenca: d("2026-12-02") });
  });
  it("sem registros", () => {
    expect(calcularFrequencia([])).toEqual({ presentes: 0, registrados: 0, faltasSeguidas: 0, ultimaPresenca: null });
  });
});

describe("pessoas", () => {
  it("lista com célula e frequência; filtro de faltosos traz só quem tem 2+ faltas seguidas", async () => {
    const todos = await listarPessoas(pastor, igrejaId, {}, dbTeste);
    expect(todos?.linhas.map((l) => l.nome)).toEqual(["Ana", "Beto", "Caio"]);
    expect(todos?.linhas[0]?.frequencia).toMatchObject({ presentes: 3, faltasSeguidas: 0 });
    expect(todos?.linhas[2]?.celula).toBeNull();

    const faltosos = await listarPessoas(pastor, igrejaId, { filtro: "faltosos" }, dbTeste);
    expect(faltosos?.linhas.map((l) => [l.nome, l.frequencia?.faltasSeguidas])).toEqual([["Beto", 2]]);
  });

  it("busca por nome ou telefone e filtra visitantes", async () => {
    expect((await listarPessoas(pastor, igrejaId, { busca: "be" }, dbTeste))?.linhas.map((l) => l.nome)).toEqual(["Beto"]);
    expect((await listarPessoas(pastor, igrejaId, { busca: "0003" }, dbTeste))?.linhas.map((l) => l.nome)).toEqual(["Caio"]);
    expect((await listarPessoas(pastor, igrejaId, { filtro: "visitantes" }, dbTeste))?.linhas.map((l) => l.nome)).toEqual(["Caio"]);
  });

  it("trocar de célula move a pessoa; telefone de outra pessoa é recusado", async () => {
    const base = { nome: "Beto", telefone: "11900000002", nascimento: "", status: "membro" as const };
    expect(await editarPessoa(pastor, igrejaId, beto, { ...base, celulaId: outraId }, "2026-12-17", dbTeste)).toEqual({ ok: true });
    expect((await fichaPessoa(pastor, igrejaId, beto, dbTeste))?.celula?.id).toBe(outraId);
    expect(await editarPessoa(pastor, igrejaId, beto, { ...base, telefone: "11900000001", celulaId: outraId }, "2026-12-17", dbTeste))
      .toEqual({ ok: false, erro: "telefone_em_uso" });
  });

  it("pastor edita batismo e cônjuge, com vínculo nos dois cadastros", async () => {
    const base = { nome: "Beto", telefone: "11900000002", nascimento: "", status: "membro" as const, celulaId };
    const caio = (await dbTeste.pessoa.findFirstOrThrow({ where: { nome: "Caio" } })).id;
    expect(await editarPessoa(pastor, igrejaId, beto, { ...base, batizado: "sim", batismo: "05/06/2015", conjuge: { tipo: "pessoa", pessoaId: caio } }, "2026-12-17", dbTeste)).toEqual({ ok: true });
    const b = await dbTeste.pessoa.findUniqueOrThrow({ where: { id: beto } });
    expect([b.batizado, b.batismoEm?.toISOString().slice(0, 10), b.conjugeId]).toEqual([true, "2015-06-05", caio]);
    expect(b.cadastroCompletoEm).not.toBeNull(); // salvar pelo pastor conclui a tarefa do líder
    expect((await dbTeste.pessoa.findUniqueOrThrow({ where: { id: caio } })).conjugeId).toBe(beto);

    expect(await editarPessoa(pastor, igrejaId, beto, { ...base, conjuge: { tipo: "nenhum" } }, "2026-12-17", dbTeste)).toEqual({ ok: true });
    expect((await dbTeste.pessoa.findUniqueOrThrow({ where: { id: caio } })).conjugeId).toBeNull();
    expect((await dbTeste.pessoa.findUniqueOrThrow({ where: { id: beto } })).batismoEm).not.toBeNull();

    expect(await editarPessoa(pastor, igrejaId, beto, { ...base, conjuge: { tipo: "pessoa", pessoaId: beto } }, "2026-12-17", dbTeste)).toEqual({ ok: false, erro: "conjuge_invalido" });
    expect(await editarPessoa(pastor, igrejaId, beto, { ...base, batizado: "sim", batismo: "99/99/2000" }, "2026-12-17", dbTeste)).toEqual({ ok: false, erro: "batismo_invalido" });
  });

  it("só o pastor vê", async () => {
    const lider: Ator = { papeis: ["lider"], celulasLideradas: [celulaId] };
    expect(await listarPessoas(lider, igrejaId, {}, dbTeste)).toBeNull();
    expect(await fichaPessoa(lider, igrejaId, ana, dbTeste)).toBeNull();
  });
});
