import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { dbTeste, limparBanco } from "../teste/db";
import { processarParabens } from "./aniversarios";
import { processarBoasVindas } from "./processarBoasVindas";
import { RODAPE_PADRAO } from "./rodape";
import type { WhatsAppSender } from "./whatsapp";

const enviados: { para: string; texto: string }[] = [];
const whatsapp: WhatsAppSender = { async enviar(para, texto) { enviados.push({ para, texto }); } };
let igrejaId: string;

beforeEach(async () => {
  await limparBanco();
  enviados.length = 0;
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  await dbTeste.mensagemModelo.createMany({
    data: [
      { igrejaId, chave: "boas_vindas", texto: "Olá {nome}!" },
      { igrejaId, chave: "aviso_lider", texto: "Visitante {nome}" },
      { igrejaId, chave: "parabens", texto: "Parabéns, {nome}!" },
    ],
  });
  await dbTeste.celula.create({
    data: { igrejaId, nome: "Paulista", latitude: -23.5614, longitude: -46.6559, diaSemana: 3, horario: "20:00", liderNome: "João", liderTelefone: "11911110000" },
  });
});
afterAll(() => dbTeste.$disconnect());

const visitante = () => dbTeste.pessoa.create({
  data: { igrejaId, nome: "Maria", telefone: "11987654321", consentimentoEm: new Date(), latitude: -23.5503, longitude: -46.6339 },
});

describe("rodapé das mensagens automáticas", () => {
  it("o texto padrão tranquiliza e explica como sair", () => {
    expect(RODAPE_PADRAO).toBe("Fique tranquilo: só enviamos mensagens importantes da igreja. Se preferir não receber, responda SAIR.");
  });

  it("boas-vindas levam o rodapé padrão; o aviso ao líder não", async () => {
    const { id } = await visitante();
    await processarBoasVindas({ pessoaId: id }, { db: dbTeste, whatsapp });

    expect(enviados[0]?.texto).toBe(`Olá Maria!\n\n${RODAPE_PADRAO}`);
    expect(enviados[1]?.texto).toBe("Visitante Maria");
  });

  it("o pastor pode editar o rodapé, e o novo texto vale para os parabéns", async () => {
    await dbTeste.mensagemModelo.create({ data: { igrejaId, chave: "rodape", texto: "Responda SAIR para não receber mais." } });
    await dbTeste.pessoa.create({
      data: { igrejaId, nome: "Ana", telefone: "11987650001", status: "membro", consentimentoEm: new Date(), dataNascimento: new Date("1985-12-14T00:00:00Z") },
    });

    await processarParabens(igrejaId, new Date("2026-12-14T09:00:00-03:00"), { db: dbTeste, whatsapp });

    expect(enviados[0]?.texto).toBe("Parabéns, Ana!\n\nResponda SAIR para não receber mais.");
  });
});
