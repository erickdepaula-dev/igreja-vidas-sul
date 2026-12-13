import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Ator } from "../acesso/pode";
import { dbTeste, limparBanco } from "../teste/db";
import { definirHorarioCelula, horarioDaCelula } from "./horarioCelula";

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

describe("definirHorarioCelula", () => {
  it("líder define o dia e o horário da própria célula", async () => {
    expect(await definirHorarioCelula(liderA, celulaA, { diaSemana: 5, horario: "19:30" }, dbTeste)).toEqual({ ok: true });
    expect(await horarioDaCelula(celulaA, dbTeste)).toEqual({ diaSemana: 5, horario: "19:30" });
  });

  it("líder não altera a célula de outro líder", async () => {
    expect(await definirHorarioCelula(liderA, celulaB, { diaSemana: 5, horario: "19:30" }, dbTeste)).toEqual({ ok: false, erro: "sem_permissao" });
    expect(await horarioDaCelula(celulaB, dbTeste)).toEqual({ diaSemana: 3, horario: "20:00" });
  });

  it("pastor também pode ajustar", async () => {
    const pastor: Ator = { papeis: ["pastor"], celulasLideradas: [] };
    expect(await definirHorarioCelula(pastor, celulaB, { diaSemana: 0, horario: "08:00" }, dbTeste)).toEqual({ ok: true });
  });

  it.each([
    { diaSemana: 7, horario: "20:00" },
    { diaSemana: -1, horario: "20:00" },
    { diaSemana: 2.5, horario: "20:00" },
    { diaSemana: 3, horario: "24:00" },
    { diaSemana: 3, horario: "8:00" },
    { diaSemana: 3, horario: "20:60" },
  ])("recusa valor inválido %o", async (valor) => {
    expect(await definirHorarioCelula(liderA, celulaA, valor, dbTeste)).toEqual({ ok: false, erro: "horario_invalido" });
  });
});
