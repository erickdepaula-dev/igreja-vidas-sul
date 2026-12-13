import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { dbTeste, limparBanco } from "../teste/db";
import { visitantesEncaminhados } from "../celulas/visitantesEncaminhados";
import { processarBoasVindas } from "./processarBoasVindas";
import { receberMensagemWhatsApp } from "./receberMensagemWhatsApp";
import type { WhatsAppSender } from "./whatsapp";

const envios: string[] = [];
const whatsapp: WhatsAppSender = { async enviar(para) { envios.push(para); } };

let igrejaId: string;
let celulaId: string;
let pessoaId: string;

beforeEach(async () => {
  await limparBanco();
  envios.length = 0;
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  await dbTeste.mensagemModelo.createMany({
    data: [
      { igrejaId, chave: "boas_vindas", texto: "Olá {nome}" },
      { igrejaId, chave: "aviso_lider", texto: "Visitante {nome}" },
    ],
  });
  celulaId = (await dbTeste.celula.create({
    data: { igrejaId, nome: "Paulista", latitude: -23.5614, longitude: -46.6559, diaSemana: 3, horario: "20:00", liderNome: "João", liderTelefone: "11911110000" },
  })).id;
  pessoaId = (await dbTeste.pessoa.create({
    data: { igrejaId, nome: "Maria", telefone: "11987654321", cep: "01001000", numero: "1", consentimentoEm: new Date(), latitude: -23.5503, longitude: -46.6339 },
  })).id;
});
afterAll(() => dbTeste.$disconnect());

const deps = () => ({ db: dbTeste });

describe("receberMensagemWhatsApp", () => {
  it.each(["SAIR", "sair", "  Sair. ", "SAÍR"])("'%s' registra o opt-out", async (texto) => {
    expect(await receberMensagemWhatsApp({ de: "5511987654321", texto }, deps())).toEqual({ acao: "opt_out" });
  });

  it("depois do SAIR, o job de boas-vindas não envia nada", async () => {
    await receberMensagemWhatsApp({ de: "5511987654321", texto: "SAIR" }, deps());

    await processarBoasVindas({ pessoaId }, { db: dbTeste, whatsapp });

    expect(envios).toEqual([]);
  });

  it("SAIR depois do encaminhamento tira o visitante do painel do líder", async () => {
    await processarBoasVindas({ pessoaId }, { db: dbTeste, whatsapp });
    expect(await visitantesEncaminhados(celulaId, dbTeste)).toHaveLength(1);

    await receberMensagemWhatsApp({ de: "5511987654321", texto: "sair" }, deps());

    expect(await visitantesEncaminhados(celulaId, dbTeste)).toEqual([]);
  });

  it("outra mensagem qualquer não muda nada", async () => {
    expect(await receberMensagemWhatsApp({ de: "5511987654321", texto: "Obrigada, vou sim!" }, deps())).toEqual({ acao: "nenhuma" });

    await processarBoasVindas({ pessoaId }, { db: dbTeste, whatsapp });
    expect(envios).toHaveLength(2);
  });

  it("número desconhecido é ignorado", async () => {
    expect(await receberMensagemWhatsApp({ de: "5521900000000", texto: "SAIR" }, deps())).toEqual({ acao: "nenhuma" });
  });
});
