import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { dbTeste, limparBanco } from "../teste/db";
import { registrarMensagemRecebida, responderComIA, telefoneDoWhatsApp, type GeradorDeResposta, type RespostaIA } from "./atendenteIA";
import type { WhatsAppSender } from "./whatsapp";

let igrejaId: string;
let enviados: { para: string; texto: string }[];
let respostaFalsa: RespostaIA;
let sistemaRecebido = "";
const whatsapp: WhatsAppSender = { async enviar(para, texto) { enviados.push({ para, texto }); } };
const gerar: GeradorDeResposta = async (sistema) => { sistemaRecebido = sistema; return respostaFalsa; };
const deps = () => ({ db: dbTeste, whatsapp, gerar });

beforeEach(async () => {
  await limparBanco();
  enviados = [];
  respostaFalsa = { resposta: "O culto é domingo às 18h.", transferir: false };
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  await dbTeste.configuracaoIA.create({ data: { igrejaId, ativo: true, instrucoes: "Culto: domingo 18h." } });
});
afterAll(() => dbTeste.$disconnect());

const receber = async (texto: string) => (await registrarMensagemRecebida(igrejaId, "11987654321", texto, "Maria", dbTeste)).conversa;

describe("atendente de IA", () => {
  it("responde pelo WhatsApp e guarda o histórico", async () => {
    const c = await receber("Que horas é o culto?");
    expect(await responderComIA(c.id, deps())).toBe("respondida");
    expect(enviados).toEqual([{ para: "5511987654321", texto: "O culto é domingo às 18h." }]);
    expect(await dbTeste.mensagemConversa.count({ where: { conversaId: c.id } })).toBe(2);
    expect(sistemaRecebido).toContain("Culto: domingo 18h.");
  });

  it("palavra de transferência passa para uma pessoa e a IA para de responder", async () => {
    const c = await receber("Quero falar com o pastor");
    expect(await responderComIA(c.id, deps())).toBe("transferida");
    const depois = await dbTeste.conversa.findUniqueOrThrow({ where: { id: c.id } });
    expect(depois.modo).toBe("humano");
    expect(depois.naoLida).toBe(true);

    await receber("Alô?");
    expect(await responderComIA(c.id, deps())).toBe("com_pessoa");
    expect(enviados).toHaveLength(1);
  });

  it("quando a IA pede transferência (ex.: assunto delicado), chama a equipe", async () => {
    respostaFalsa = { resposta: "", transferir: true };
    const c = await receber("Estou passando por um luto");
    expect(await responderComIA(c.id, deps())).toBe("transferida");
  });

  it("desligada não responde", async () => {
    await dbTeste.configuracaoIA.update({ where: { igrejaId }, data: { ativo: false } });
    const c = await receber("Oi");
    expect(await responderComIA(c.id, deps())).toBe("desligada");
    expect(enviados).toEqual([]);
  });

  it("usa os dados do membro cadastrado", async () => {
    await dbTeste.pessoa.create({ data: { igrejaId, nome: "Maria Souza", telefone: "11987654321", status: "membro" } });
    const c = await receber("Oi");
    await responderComIA(c.id, deps());
    expect(sistemaRecebido).toContain("Maria Souza");
    expect(sistemaRecebido).toContain("É membro");
  });

  it("converte o número do WhatsApp para o formato salvo", () => {
    expect(telefoneDoWhatsApp("5511987654321")).toBe("11987654321");
  });
});
