import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Ator } from "../acesso/pode";
import { dbTeste, limparBanco } from "../teste/db";
import { alertasSemRetorno } from "./alertaSemRetorno";
import { atualizarStatusVisitante, passosDoVisitante, registrarAceiteMembro } from "./acompanharVisitante";

let igrejaId: string;
let celulaId: string;
let outraCelulaId: string;
let pessoaId: string;
let lider: Ator;

beforeEach(async () => {
  await limparBanco();
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  const celula = (dados: { nome: string }) =>
    dbTeste.celula.create({ data: { igrejaId, ...dados, diaSemana: 3, horario: "20:00", liderNome: "João", liderTelefone: "11911110000" } });
  celulaId = (await celula({ nome: "Paulista" })).id;
  outraCelulaId = (await celula({ nome: "Centro" })).id;
  pessoaId = (await dbTeste.pessoa.create({ data: { igrejaId, nome: "Maria", telefone: "11987654321", consentimentoEm: new Date() } })).id;
  await dbTeste.encaminhamento.create({ data: { pessoaId, celulaId, criadoEm: new Date("2026-12-01T12:00:00Z") } });
  lider = { papeis: ["lider"], celulasLideradas: [celulaId] };
});
afterAll(() => dbTeste.$disconnect());

describe("atualizarStatusVisitante", () => {
  it("tirar do 'novo' encerra o alerta de 72h", async () => {
    const agora = new Date("2026-12-10T12:00:00Z");
    expect(await alertasSemRetorno(igrejaId, agora, dbTeste)).toHaveLength(1);

    expect(await atualizarStatusVisitante(lider, celulaId, pessoaId, "contatado", "2026-12-10", dbTeste)).toEqual({ ok: true });

    expect(await alertasSemRetorno(igrejaId, agora, dbTeste)).toEqual([]);
  });

  it("o líder propõe, mas não confirma membro (quem confirma é o pastor)", async () => {
    expect(await atualizarStatusVisitante(lider, celulaId, pessoaId, "proposto_membro", "2026-12-10", dbTeste)).toEqual({ ok: true });
    expect(await atualizarStatusVisitante(lider, celulaId, pessoaId, "membro", "2026-12-10", dbTeste)).toEqual({ ok: false, erro: "status_invalido" });
    expect(passosDoVisitante(lider)).not.toContain("membro");
  });

  it("o pastor confirma: virar membro coloca na célula e registra a data", async () => {
    const pastor: Ator = { papeis: ["pastor"], celulasLideradas: [] };
    expect(passosDoVisitante(pastor)).toContain("membro");
    await atualizarStatusVisitante(pastor, celulaId, pessoaId, "membro", "2026-12-10", dbTeste);

    const p = await dbTeste.pessoa.findUniqueOrThrow({ where: { id: pessoaId }, include: { celulas: true } });
    expect(p.status).toBe("membro");
    expect(p.membroDesde?.toISOString().slice(0, 10)).toBe("2026-12-10");
    expect(p.celulas.map((c) => c.celulaId)).toEqual([celulaId]);
  });

  it("líder de outra célula não altera", async () => {
    const outro: Ator = { papeis: ["lider"], celulasLideradas: [outraCelulaId] };
    expect(await atualizarStatusVisitante(outro, celulaId, pessoaId, "contatado", "2026-12-10", dbTeste)).toEqual({ ok: false, erro: "sem_permissao" });
    expect(await atualizarStatusVisitante(outro, outraCelulaId, pessoaId, "contatado", "2026-12-10", dbTeste)).toEqual({ ok: false, erro: "nao_encontrado" });
  });

  it("não volta para 'novo'", async () => {
    expect(await atualizarStatusVisitante(lider, celulaId, pessoaId, "novo", "2026-12-10", dbTeste)).toEqual({ ok: false, erro: "status_invalido" });
  });
});

describe("registrarAceiteMembro", () => {
  it("registra o aceite de membro importado e guarda quem registrou", async () => {
    const importado = await dbTeste.pessoa.create({
      data: { igrejaId, nome: "José", telefone: "11900000000", status: "membro", celulas: { create: { celulaId } } },
    });
    expect(await registrarAceiteMembro(lider, "usuario-lider", celulaId, importado.id, new Date(), dbTeste)).toBe(true);
    const p = await dbTeste.pessoa.findUniqueOrThrow({ where: { id: importado.id } });
    expect(p.consentimentoPor).toBe("usuario-lider");
    expect(p.consentimentoEm).not.toBeNull();
  });

  it("não registra para quem não é da célula", async () => {
    expect(await registrarAceiteMembro(lider, "u", celulaId, pessoaId, new Date(), dbTeste)).toBe(false);
  });
});
