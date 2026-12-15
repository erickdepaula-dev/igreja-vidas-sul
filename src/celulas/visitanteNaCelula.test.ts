import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Ator } from "../acesso/pode";
import { dbTeste, limparBanco } from "../teste/db";
import { alertasSemRetorno } from "./alertaSemRetorno";
import { registrarPresenca } from "./presenca";
import { visitantesEncaminhados } from "./visitantesEncaminhados";
import { adicionarVisitanteNaCelula } from "./visitanteNaCelula";
import { resumoDashboard } from "../dashboard/resumoDashboard";
import { processarBoasVindas } from "../mensagens/processarBoasVindas";

let igrejaId: string;
let celulaId: string;
let outraId: string;
let lider: Ator;
const agora = new Date("2026-12-16T23:00:00Z");
const dados = () => ({ celulaId, data: "2026-12-16", nome: "Paula", telefone: "(11) 95555-0000", consentimento: true });

beforeEach(async () => {
  await limparBanco();
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  const celula = (nome: string) =>
    dbTeste.celula.create({ data: { igrejaId, nome, diaSemana: 3, horario: "20:00", liderNome: "João", liderTelefone: "11911110000" } });
  celulaId = (await celula("Paulista")).id;
  outraId = (await celula("Centro")).id;
  lider = { papeis: ["lider"], celulasLideradas: [celulaId] };
});
afterAll(() => dbTeste.$disconnect());

const presencaDe = async (pessoaId: string, cid = celulaId) =>
  dbTeste.presenca.findFirst({ where: { pessoaId, encontro: { celulaId: cid, data: new Date("2026-12-16T00:00:00Z") } } });

describe("visitante direto na célula", () => {
  it("cadastra, marca presença no encontro e passa a ser acompanhado pela célula (sem alerta de 72h)", async () => {
    const r = await adicionarVisitanteNaCelula(lider, "u-lider", dados(), agora, dbTeste);
    if (!r.ok) throw new Error(r.erro);
    expect(r.jaCadastrado).toBe(false);
    expect((await presencaDe(r.pessoaId))?.presente).toBe(true);

    const p = await dbTeste.pessoa.findUniqueOrThrow({ where: { id: r.pessoaId } });
    expect(p.status).toBe("foi_a_celula");
    expect(p.consentimentoPor).toBe("u-lider");
    expect((await visitantesEncaminhados(celulaId, dbTeste)).map((v) => v.nome)).toEqual(["Paula"]);
    // Já foi à célula: o líder deu retorno, então não gera alerta.
    expect(await alertasSemRetorno(igrejaId, new Date("2026-12-25T12:00:00Z"), dbTeste)).toEqual([]);
  });

  it("telefone já cadastrado não duplica", async () => {
    const existente = await dbTeste.pessoa.create({ data: { igrejaId, nome: "Paula S.", telefone: "11955550000" } });
    const r = await adicionarVisitanteNaCelula(lider, "u", dados(), agora, dbTeste);
    expect(r).toEqual({ ok: true, pessoaId: existente.id, jaCadastrado: true });
    expect(await dbTeste.pessoa.count()).toBe(1);
  });

  it("membro de outra célula só ganha a presença, sem mudar de célula", async () => {
    const membro = await dbTeste.pessoa.create({
      data: { igrejaId, nome: "Rui", telefone: "11955550000", status: "membro", celulas: { create: { celulaId: outraId } } },
    });
    await adicionarVisitanteNaCelula(lider, "u", dados(), agora, dbTeste);
    expect((await presencaDe(membro.id))?.presente).toBe(true);
    expect((await dbTeste.celulaMembro.findMany({ where: { pessoaId: membro.id } })).map((c) => c.celulaId)).toEqual([outraId]);
    expect(await dbTeste.encaminhamento.count()).toBe(0);
  });

  it("salvar a presença depois mantém o visitante marcado", async () => {
    const r = await adicionarVisitanteNaCelula(lider, "u", dados(), agora, dbTeste);
    if (!r.ok) throw new Error(r.erro);
    await registrarPresenca(lider, { celulaId, data: "2026-12-16", presentes: [r.pessoaId] }, dbTeste);
    expect((await presencaDe(r.pessoaId))?.presente).toBe(true);
  });

  it("líder de outra célula não pode; telefone inválido é recusado", async () => {
    const outro: Ator = { papeis: ["lider"], celulasLideradas: [outraId] };
    expect(await adicionarVisitanteNaCelula(outro, "u", dados(), agora, dbTeste)).toEqual({ ok: false, erro: "sem_permissao" });
    expect(await adicionarVisitanteNaCelula(lider, "u", { ...dados(), telefone: "123" }, agora, dbTeste)).toEqual({ ok: false, erro: "telefone_invalido" });
  });
});

describe("visitante na célula com data impossível", () => {
  it("recusa 31/02 em vez de gravar o encontro em outro dia", async () => {
    expect(await adicionarVisitanteNaCelula(lider, "u-lider", { ...dados(), data: "2026-02-31" }, agora, dbTeste))
      .toEqual({ ok: false, erro: "dados_invalidos" });
  });

  it("presença também recusa 31/02", async () => {
    expect(await registrarPresenca(lider, { celulaId, data: "2026-02-31", presentes: [] }, dbTeste))
      .toEqual({ ok: false, erro: "data_invalida" });
  });
});

describe("visitante da célula conta como visita", () => {
  const pastor: Ator = { papeis: ["pastor"], celulasLideradas: [] };

  it("entra em 'visitantes do mês' no dashboard", async () => {
    await adicionarVisitanteNaCelula(lider, "u-lider", dados(), agora, dbTeste);

    const r = await resumoDashboard(pastor, igrejaId, "2026-12", dbTeste);
    expect(r.ok && r.pessoas.visitantes).toBe(1);
  });

  it("recebe as boas-vindas, mas o líder não é avisado de quem ele mesmo registrou", async () => {
    await dbTeste.mensagemModelo.createMany({
      data: [
        { igrejaId, chave: "boas_vindas", texto: "Olá {nome}" },
        { igrejaId, chave: "aviso_lider", texto: "Visitante {nome}" },
      ],
    });
    const r = await adicionarVisitanteNaCelula(lider, "u-lider", dados(), agora, dbTeste);
    if (!r.ok) throw new Error(r.erro);
    const enviados: string[] = [];

    await processarBoasVindas({ pessoaId: r.pessoaId }, {
      db: dbTeste, whatsapp: { async enviar(para) { enviados.push(para); } },
    });

    expect(enviados).toEqual(["5511955550000"]);
  });

  it("membro de outra célula que visita não conta como visitante", async () => {
    const membro = await dbTeste.pessoa.create({
      data: { igrejaId, nome: "Rita", telefone: "11955550000", status: "membro", celulas: { create: { celulaId: outraId } } },
    });
    await adicionarVisitanteNaCelula(lider, "u-lider", dados(), agora, dbTeste);

    const r = await resumoDashboard(pastor, igrejaId, "2026-12", dbTeste);
    expect(r.ok && r.pessoas.visitantes).toBe(0);
    expect(membro.id).toBeTruthy();
  });
});
