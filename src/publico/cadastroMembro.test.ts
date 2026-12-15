import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Ator } from "../acesso/pode";
import { resumoDashboard } from "../dashboard/resumoDashboard";
import { aniversariantesDoMes, processarParabens } from "../mensagens/aniversarios";
import { receberMensagemWhatsApp } from "../mensagens/receberMensagemWhatsApp";
import { registrarPresenca } from "../celulas/presenca";
import { dbTeste, limparBanco } from "../teste/db";
import type { Geocodificador } from "../visitantes/cadastrarVisitante";
import { cadastroPublicoMembro, lideresParaEscolha } from "./cadastroMembro";

const geocodificar: Geocodificador = async () => ({ logradouro: "R", bairro: "Colinas", cidade: "SP", coord: { lat: -23.55, lng: -46.63 } });
const pastor: Ator = { papeis: ["pastor"], celulasLideradas: [] };
let igrejaId: string;
let celulaRui: string;
let celulaAna: string;

beforeEach(async () => {
  await limparBanco();
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  celulaRui = (await dbTeste.celula.create({
    data: { igrejaId, nome: "Colinas", bairro: "Jd. Colinas", logradouro: "Rua Secreta", numero: "10", diaSemana: 3, horario: "20:00", liderNome: "Rui", liderTelefone: "11933330000" },
  })).id;
  celulaAna = (await dbTeste.celula.create({
    data: { igrejaId, nome: "Esperança", diaSemana: 5, horario: "19:30", liderNome: "Ana", liderTelefone: "11944440000" },
  })).id;
  await dbTeste.mensagemModelo.create({ data: { igrejaId, chave: "parabens", texto: "Parabéns {nome}" } });
});
afterAll(() => dbTeste.$disconnect());

const formulario = (extra: Partial<Parameters<typeof cadastroPublicoMembro>[1]> = {}) => ({
  nome: "Carla Dias", telefone: "(11) 98765-0009", cep: "01001-000", numero: "5",
  nascimento: "14/12/1990", celulaId: celulaRui, aceite: true, ...extra,
});
const deps = () => ({ db: dbTeste, geocodificar });

describe("lideresParaEscolha", () => {
  it("lista líderes com célula, bairro, dia e horário — sem telefone nem endereço do líder", async () => {
    const lista = await lideresParaEscolha(igrejaId, dbTeste);

    expect(lista).toEqual([
      { celulaId: celulaAna, lider: "Ana", celula: "Esperança", bairro: null, diaSemana: 5, horario: "19:30" },
      { celulaId: celulaRui, lider: "Rui", celula: "Colinas", bairro: "Jd. Colinas", diaSemana: 3, horario: "20:00" },
    ]);
  });
});

describe("cadastroPublicoMembro", () => {
  it("quem escolhe o líder vira membro da célula dele, com consentimento registrado", async () => {
    expect(await cadastroPublicoMembro(igrejaId, formulario(), deps())).toEqual({ ok: true });

    const r = await resumoDashboard(pastor, igrejaId, "2026-12", dbTeste);
    expect(r.ok && r.pessoas.totalMembros).toBe(1);
    const lider: Ator = { papeis: ["lider"], celulasLideradas: [celulaRui] };
    expect(await registrarPresenca(lider, { celulaId: celulaRui, data: "2026-12-16", presentes: [] }, dbTeste))
      .toEqual({ ok: true, presentes: 0, faltas: 1 });
  });

  it("com o aceite, passa a receber as mensagens (ex.: parabéns)", async () => {
    await cadastroPublicoMembro(igrejaId, formulario(), deps());
    const enviados: string[] = [];

    await processarParabens(igrejaId, new Date("2026-12-14T09:00:00-03:00"), {
      db: dbTeste, whatsapp: { async enviar(para) { enviados.push(para); } },
    });
    expect(enviados).toEqual(["5511987650009"]);
  });

  it("sem marcar o aceite, nada é gravado", async () => {
    expect(await cadastroPublicoMembro(igrejaId, formulario({ aceite: false }), deps())).toEqual({ ok: false, erro: "aceite_obrigatorio" });
    const r = await resumoDashboard(pastor, igrejaId, "2026-12", dbTeste);
    expect(r.ok && r.pessoas.totalMembros).toBe(0);
  });

  it("quem já estava cadastrado (importado ou visitante) é atualizado, sem duplicar", async () => {
    await dbTeste.pessoa.create({ data: { igrejaId, nome: "Carla", telefone: "11987650009" } });

    expect(await cadastroPublicoMembro(igrejaId, formulario(), deps())).toEqual({ ok: true });
    const r = await resumoDashboard(pastor, igrejaId, "2026-12", dbTeste);
    expect(r.ok && r.pessoas.totalMembros).toBe(1);
  });

  it("o link não desfaz o SAIR: quem digitar o telefone de outra pessoa não a reinscreve", async () => {
    await cadastroPublicoMembro(igrejaId, formulario(), deps());
    await receberMensagemWhatsApp({ de: "5511987650009", texto: "SAIR" }, { db: dbTeste });

    expect(await cadastroPublicoMembro(igrejaId, formulario(), deps())).toEqual({ ok: true });
    const enviados: string[] = [];
    await processarParabens(igrejaId, new Date("2026-12-14T09:00:00-03:00"), {
      db: dbTeste, whatsapp: { async enviar(para) { enviados.push(para); } },
    });
    expect(enviados).toHaveLength(0);
  });

  it("quem já deu o aceite não tem o nome trocado pelo link", async () => {
    await cadastroPublicoMembro(igrejaId, formulario(), deps());
    await cadastroPublicoMembro(igrejaId, formulario({ nome: "Nome Trocado" }), deps());

    const lista = await aniversariantesDoMes(igrejaId, { mes: "2026-12" }, dbTeste);
    expect(lista.map((a) => a.nome)).toEqual(["Carla Dias"]);
  });

  it("quem já deu o aceite não é mudado de célula pelo link (a troca passa pelo líder ou pastor)", async () => {
    await cadastroPublicoMembro(igrejaId, formulario(), deps());
    await cadastroPublicoMembro(igrejaId, formulario({ celulaId: celulaAna }), deps());

    const liderRui: Ator = { papeis: ["lider"], celulasLideradas: [celulaRui] };
    expect(await registrarPresenca(liderRui, { celulaId: celulaRui, data: "2026-12-16", presentes: [] }, dbTeste))
      .toEqual({ ok: true, presentes: 0, faltas: 1 });
  });

  it.each([
    [{ telefone: "123" }, "telefone_invalido"],
    [{ celulaId: "nao-existe" }, "celula_invalida"],
    [{ nome: "  " }, "dados_invalidos"],
    [{ nascimento: "31/02/1990" }, "dados_invalidos"],
  ] as const)("recusa %o com %s", async (errado, erro) => {
    expect(await cadastroPublicoMembro(igrejaId, formulario(errado), deps())).toEqual({ ok: false, erro });
  });
});
