import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { dbTeste, limparBanco } from "../teste/db";
import { cadastrarVisitante, type Geocodificador } from "./cadastrarVisitante";

const geocodificaPaulista: Geocodificador = async () => ({
  logradouro: "Avenida Paulista", bairro: "Bela Vista", cidade: "São Paulo",
  coord: { lat: -23.5614, lng: -46.6559 },
});
const geocodificadorSemResultado: Geocodificador = async () => null;

let igrejaId: string;
const diacono = "usuario-diacono-1";

beforeEach(async () => {
  await limparBanco();
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
});
afterAll(() => dbTeste.$disconnect());

const entrada = (extra: Partial<Parameters<typeof cadastrarVisitante>[0]> = {}) => ({
  igrejaId, nome: "Maria Souza", telefone: "(11) 98765-4321",
  cep: "01310-100", numero: "1000", consentimento: true, ...extra,
});

describe("cadastrarVisitante", () => {
  it("cadastra uma pessoa nova com a primeira visita e a localização", async () => {
    const r = await cadastrarVisitante(entrada(), diacono, { db: dbTeste, geocodificar: geocodificaPaulista });

    expect(r).toMatchObject({ ok: true, novaPessoa: true, totalVisitas: 1, semLocalizacao: false });
  });

  it("telefone já cadastrado (em outro formato) registra nova visita na mesma pessoa", async () => {
    const deps = { db: dbTeste, geocodificar: geocodificaPaulista };
    const primeira = await cadastrarVisitante(entrada(), diacono, deps);
    const segunda = await cadastrarVisitante(entrada({ telefone: "11987654321" }), diacono, deps);

    expect(segunda).toMatchObject({ ok: true, novaPessoa: false, totalVisitas: 2 });
    if (primeira.ok && segunda.ok) expect(segunda.pessoaId).toBe(primeira.pessoaId);
  });

  it("recusa cadastro sem consentimento do visitante", async () => {
    const r = await cadastrarVisitante(entrada({ consentimento: false }), diacono, { db: dbTeste, geocodificar: geocodificaPaulista });

    expect(r).toEqual({ ok: false, erro: "consentimento_obrigatorio" });
  });

  it("recusa telefone sem DDD", async () => {
    const r = await cadastrarVisitante(entrada({ telefone: "98765-4321" }), diacono, { db: dbTeste, geocodificar: geocodificaPaulista });

    expect(r).toEqual({ ok: false, erro: "telefone_invalido" });
  });

  it("endereço não localizado: cadastra mesmo assim e sinaliza para a fila sem célula", async () => {
    const r = await cadastrarVisitante(entrada(), diacono, { db: dbTeste, geocodificar: geocodificadorSemResultado });

    expect(r).toMatchObject({ ok: true, novaPessoa: true, semLocalizacao: true });
  });
});
