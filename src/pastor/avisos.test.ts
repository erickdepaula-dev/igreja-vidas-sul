import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Ator } from "../acesso/pode";
import { receberMensagemWhatsApp } from "../mensagens/receberMensagemWhatsApp";
import { RODAPE_PADRAO } from "../mensagens/rodape";
import type { WhatsAppSender } from "../mensagens/whatsapp";
import { dbTeste, limparBanco } from "../teste/db";
import { criarAviso, destinatariosDeAviso, processarProximoEnvioAviso, progressoAviso } from "./avisos";

const pastor: Ator = { papeis: ["pastor"], celulasLideradas: [] };
const as10h = new Date("2026-12-13T10:00:00-03:00");
let igrejaId: string;
let enviados: { para: string; texto: string }[];
let falharPara: Set<string>;
const whatsapp: WhatsAppSender = {
  async enviar(para, texto) {
    if (falharPara.has(para)) throw new Error("falhou");
    enviados.push({ para, texto });
  },
};
const deps = () => ({ db: dbTeste, whatsapp, intervaloMs: () => 30_000 });

beforeEach(async () => {
  await limparBanco();
  enviados = [];
  falharPara = new Set();
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  const pessoa = (nome: string, telefone: string, extra: object = {}) =>
    dbTeste.pessoa.create({ data: { igrejaId, nome, telefone, status: "membro", consentimentoEm: new Date(), ...extra } });
  await pessoa("Ana", "11900000001");
  await pessoa("Bia", "11900000002");
  await pessoa("Sem aceite", "11900000003", { consentimentoEm: null });
  await pessoa("Saiu", "11900000004", { optOutEm: new Date() });
  await pessoa("Visitante", "11900000005", { status: "novo" });
});
afterAll(() => dbTeste.$disconnect());

async function criar(texto = "Culto especial domingo às 18h!", agora = as10h) {
  const r = await criarAviso(pastor, igrejaId, "pastor-1", texto, agora, dbTeste);
  if (!r.ok) throw new Error(r.erro);
  return r;
}

describe("avisos do pastor", () => {
  it("a prévia conta só membros com aceite e sem SAIR", async () => {
    expect(await destinatariosDeAviso(igrejaId, dbTeste)).toBe(2);
  });

  it("envia um por vez, com rodapé, espaçando 20–40s entre as mensagens", async () => {
    const { avisoId, destinatarios } = await criar();
    expect(destinatarios).toBe(2);

    const primeiro = await processarProximoEnvioAviso(avisoId, as10h, deps());
    expect(primeiro).toEqual({ status: "enviado", proximoEm: new Date(as10h.getTime() + 30_000) });
    expect(enviados).toEqual([{ para: "5511900000001", texto: `Culto especial domingo às 18h!\n\n${RODAPE_PADRAO}` }]);

    if (primeiro.status === "concluido") throw new Error("deveria haver mais envios");
    await processarProximoEnvioAviso(avisoId, primeiro.proximoEm, deps());
    expect(await processarProximoEnvioAviso(avisoId, as10h, deps())).toEqual({ status: "concluido" });
    expect(await progressoAviso(avisoId, dbTeste)).toEqual({ total: 2, enviados: 2, falharam: 0, pendentes: 0 });
  });

  it("fora da janela 9h–20h não envia e agenda para o próximo horário permitido", async () => {
    const { avisoId } = await criar();
    const as21h = new Date("2026-12-13T21:00:00-03:00");

    expect(await processarProximoEnvioAviso(avisoId, as21h, deps()))
      .toEqual({ status: "aguardando_janela", proximoEm: new Date("2026-12-14T09:00:00-03:00") });
    expect(enviados).toEqual([]);
  });

  it("falha num número é registrada e o envio segue para os outros", async () => {
    falharPara.add("5511900000001");
    const { avisoId } = await criar();

    await processarProximoEnvioAviso(avisoId, as10h, deps());
    await processarProximoEnvioAviso(avisoId, as10h, deps());

    expect(await progressoAviso(avisoId, dbTeste)).toEqual({ total: 2, enviados: 1, falharam: 1, pendentes: 0 });
  });

  it("quem responde SAIR no meio do envio não recebe o aviso", async () => {
    const { avisoId } = await criar();
    await receberMensagemWhatsApp({ de: "5511900000001", texto: "SAIR" }, { db: dbTeste });

    await processarProximoEnvioAviso(avisoId, as10h, deps());
    await processarProximoEnvioAviso(avisoId, as10h, deps());

    expect(enviados.map((e) => e.para)).toEqual(["5511900000002"]);
  });

  it("no máximo um aviso por dia", async () => {
    await criar();
    const mesmoDia = new Date("2026-12-13T19:00:00-03:00");
    expect(await criarAviso(pastor, igrejaId, "pastor-1", "Outro", mesmoDia, dbTeste)).toEqual({ ok: false, erro: "limite_diario" });
    expect((await criarAviso(pastor, igrejaId, "pastor-1", "Outro", new Date("2026-12-14T10:00:00-03:00"), dbTeste)).ok).toBe(true);
  });

  it("texto vazio e quem não é pastor são recusados", async () => {
    expect(await criarAviso(pastor, igrejaId, "p", "   ", as10h, dbTeste)).toEqual({ ok: false, erro: "texto_vazio" });
    const lider: Ator = { papeis: ["lider"], celulasLideradas: [] };
    expect(await criarAviso(lider, igrejaId, "l", "Oi", as10h, dbTeste)).toEqual({ ok: false, erro: "sem_permissao" });
  });
});
