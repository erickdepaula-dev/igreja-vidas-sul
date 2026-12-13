import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Ator } from "../acesso/pode";
import { dbTeste, limparBanco } from "../teste/db";
import { celulaMaisProxima } from "../dominio/celulaMaisProxima";
import type { Geocodificador } from "../visitantes/cadastrarVisitante";
import { definirEnderecoCelula, localDaCelula } from "./enderecoCelula";

const casaDoLider: Geocodificador = async () => ({
  logradouro: "Rua das Colinas", bairro: "Jardim Colinas", cidade: "São Paulo",
  coord: { lat: -23.5614, lng: -46.6559 },
});
const naoEncontrado: Geocodificador = async () => null;

let celulaA: string;
let celulaB: string;
let liderA: Ator;

beforeEach(async () => {
  await limparBanco();
  const igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  const criar = async (nome: string) => (await dbTeste.celula.create({
    data: { igrejaId, nome, latitude: 0, longitude: 0, diaSemana: 3, horario: "20:00", liderNome: "L", liderTelefone: "11900000000" },
  })).id;
  celulaA = await criar("Colinas");
  celulaB = await criar("Esperança");
  liderA = { papeis: ["lider"], celulasLideradas: [celulaA] };
});
afterAll(() => dbTeste.$disconnect());

describe("definirEnderecoCelula", () => {
  it("líder informa CEP e número; a célula passa a ser encontrada pela distância", async () => {
    const r = await definirEnderecoCelula(liderA, celulaA, { cep: "01310-100", numero: "50" }, { db: dbTeste, geocodificar: casaDoLider });

    expect(r).toEqual({ ok: true, bairro: "Jardim Colinas" });
    const local = await localDaCelula(celulaA, dbTeste);
    const praçaDaSé = { lat: -23.5503, lng: -46.6339 };
    expect(local.coord && celulaMaisProxima(praçaDaSé, [{ id: celulaA, coord: local.coord }], 3)?.id).toBe(celulaA);
  });

  it("líder não altera o endereço da célula de outro líder", async () => {
    const r = await definirEnderecoCelula(liderA, celulaB, { cep: "01310-100", numero: "50" }, { db: dbTeste, geocodificar: casaDoLider });

    expect(r).toEqual({ ok: false, erro: "sem_permissao" });
    expect((await localDaCelula(celulaB, dbTeste)).coord).toEqual({ lat: 0, lng: 0 });
  });

  it("endereço não localizado não apaga a localização anterior", async () => {
    await definirEnderecoCelula(liderA, celulaA, { cep: "01310-100", numero: "50" }, { db: dbTeste, geocodificar: casaDoLider });

    const r = await definirEnderecoCelula(liderA, celulaA, { cep: "99999-999", numero: "1" }, { db: dbTeste, geocodificar: naoEncontrado });

    expect(r).toEqual({ ok: false, erro: "endereco_nao_localizado" });
    expect((await localDaCelula(celulaA, dbTeste)).bairro).toBe("Jardim Colinas");
  });

  it("recusa CEP com formato inválido sem consultar o geocodificador", async () => {
    let consultou = false;
    const espiao: Geocodificador = async () => { consultou = true; return null; };

    expect(await definirEnderecoCelula(liderA, celulaA, { cep: "123", numero: "50" }, { db: dbTeste, geocodificar: espiao }))
      .toEqual({ ok: false, erro: "cep_invalido" });
    expect(consultou).toBe(false);
  });
});
