import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { dbTeste, limparBanco } from "../teste/db";
import { processarBoasVindas } from "./processarBoasVindas";
import { RODAPE_PADRAO } from "./rodape";
import type { WhatsAppSender } from "./whatsapp";

type Envio = { para: string; texto: string };

/** WhatsApp falso: registra envios e pode falhar para números escolhidos. */
function whatsappFalso(falharPara: Set<string> = new Set()) {
  const enviados: Envio[] = [];
  const sender: WhatsAppSender = {
    async enviar(para, texto) {
      if (falharPara.has(para)) throw new Error("Evolution indisponível");
      enviados.push({ para, texto });
    },
  };
  return { sender, enviados };
}

let igrejaId: string;
const sé = { latitude: -23.5503, longitude: -46.6339 };

async function criarVisitante(extra: { latitude?: number | null; longitude?: number | null; optOutEm?: Date } = {}) {
  return dbTeste.pessoa.create({
    data: {
      igrejaId, nome: "Maria Souza", telefone: "11987654321", cep: "01001000", numero: "1",
      consentimentoEm: new Date(), ...sé, ...extra,
    },
  });
}

beforeEach(async () => {
  await limparBanco();
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  await dbTeste.mensagemModelo.createMany({
    data: [
      { igrejaId, chave: "boas_vindas", texto: "Olá {nome}! Que alegria ter você. {lider} vai falar com você." },
      { igrejaId, chave: "aviso_lider", texto: "Novo visitante perto da sua célula: {nome}, {telefone}." },
    ],
  });
  await dbTeste.celula.createMany({
    data: [
      // Paulista ~2,6 km da Sé (dentro do raio); Ibirapuera ~4,8 km (fora).
      { igrejaId, nome: "Paulista", latitude: -23.5614, longitude: -46.6559, diaSemana: 3, horario: "20:00", liderNome: "João", liderTelefone: "11911110000" },
      { igrejaId, nome: "Ibirapuera", latitude: -23.5874, longitude: -46.6576, diaSemana: 4, horario: "20:00", liderNome: "Ana", liderTelefone: "11922220000" },
    ],
  });
});
afterAll(() => dbTeste.$disconnect());

describe("processarBoasVindas", () => {
  it("dá boas-vindas ao visitante e avisa o líder da célula mais próxima", async () => {
    const { id } = await criarVisitante();
    const wa = whatsappFalso();

    const r = await processarBoasVindas({ pessoaId: id }, { db: dbTeste, whatsapp: wa.sender });

    expect(r).toEqual({ resultado: "encaminhado", celula: "Paulista" });
    expect(wa.enviados).toEqual([
      { para: "5511987654321", texto: `Olá Maria Souza! Que alegria ter você. João vai falar com você.\n\n${RODAPE_PADRAO}` },
      { para: "5511911110000", texto: "Novo visitante perto da sua célula: Maria Souza, (11) 98765-4321." },
    ]);
  });

  it("sem célula a até 3 km: dá boas-vindas e manda para a fila sem célula, sem avisar líder", async () => {
    await dbTeste.celula.deleteMany({ where: { nome: "Paulista" } });
    const { id } = await criarVisitante();
    const wa = whatsappFalso();

    const r = await processarBoasVindas({ pessoaId: id }, { db: dbTeste, whatsapp: wa.sender });

    expect(r).toEqual({ resultado: "sem_celula" });
    expect(wa.enviados).toEqual([
      { para: "5511987654321", texto: `Olá Maria Souza! Que alegria ter você. Nossa equipe vai falar com você.\n\n${RODAPE_PADRAO}` },
    ]);
  });

  it("visitante sem localização vai para a fila sem célula", async () => {
    const { id } = await criarVisitante({ latitude: null, longitude: null });
    const wa = whatsappFalso();

    expect(await processarBoasVindas({ pessoaId: id }, { db: dbTeste, whatsapp: wa.sender })).toEqual({ resultado: "sem_celula" });
  });

  it("visitante que pediu para sair não recebe nada e não é encaminhado", async () => {
    const { id } = await criarVisitante({ optOutEm: new Date() });
    const wa = whatsappFalso();

    const r = await processarBoasVindas({ pessoaId: id }, { db: dbTeste, whatsapp: wa.sender });

    expect(r).toEqual({ resultado: "ignorado_opt_out" });
    expect(wa.enviados).toEqual([]);
  });

  it("falha ao avisar o líder lança erro; o retry avisa o líder sem repetir as boas-vindas", async () => {
    const { id } = await criarVisitante();
    const falhando = whatsappFalso(new Set(["5511911110000"]));
    await expect(processarBoasVindas({ pessoaId: id }, { db: dbTeste, whatsapp: falhando.sender })).rejects.toThrow();

    const retry = whatsappFalso();
    await processarBoasVindas({ pessoaId: id }, { db: dbTeste, whatsapp: retry.sender });

    expect(retry.enviados.map((e) => e.para)).toEqual(["5511911110000"]);
  });

  it("job repetido depois de concluído não envia nada de novo", async () => {
    const { id } = await criarVisitante();
    await processarBoasVindas({ pessoaId: id }, { db: dbTeste, whatsapp: whatsappFalso().sender });

    const segunda = whatsappFalso();
    await processarBoasVindas({ pessoaId: id }, { db: dbTeste, whatsapp: segunda.sender });

    expect(segunda.enviados).toEqual([]);
  });
});

describe("processarBoasVindas com célula ainda sem endereço", () => {
  it("célula recém-criada pelo líder, sem localização, não recebe encaminhamento", async () => {
    await dbTeste.celula.deleteMany({});
    await dbTeste.celula.create({
      data: { igrejaId, nome: "Nova", diaSemana: 3, horario: "20:00", liderNome: "Rui", liderTelefone: "11933330000" },
    });
    const { id } = await criarVisitante();

    expect(await processarBoasVindas({ pessoaId: id }, { db: dbTeste, whatsapp: whatsappFalso().sender })).toEqual({ resultado: "sem_celula" });
  });
});
