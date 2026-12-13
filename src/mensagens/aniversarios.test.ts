import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { dbTeste, limparBanco } from "../teste/db";
import { aniversariantesDoMes, processarParabens } from "./aniversarios";
import { RODAPE_PADRAO } from "./rodape";
import type { WhatsAppSender } from "./whatsapp";

let igrejaId: string;
let celulaA: string;
let seq = 0;
const enviados: { para: string; texto: string }[] = [];
const whatsapp: WhatsAppSender = { async enviar(para, texto) { enviados.push({ para, texto }); } };

async function membro(nome: string, nascimento: string | null, extra: { optOutEm?: Date; status?: "novo" | "membro"; celula?: string; semConsentimento?: boolean } = {}) {
  seq += 1;
  const p = await dbTeste.pessoa.create({
    data: {
      igrejaId, nome, telefone: `119100${String(seq).padStart(5, "0")}`, cep: "01001000", numero: "1",
      consentimentoEm: extra.semConsentimento ? null : new Date(), status: extra.status ?? "membro", optOutEm: extra.optOutEm,
      dataNascimento: nascimento ? new Date(`${nascimento}T00:00:00Z`) : null,
    },
  });
  if (extra.celula) await dbTeste.celulaMembro.create({ data: { celulaId: extra.celula, pessoaId: p.id } });
  return p;
}

beforeEach(async () => {
  await limparBanco();
  enviados.length = 0;
  seq = 0;
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
  await dbTeste.mensagemModelo.create({ data: { igrejaId, chave: "parabens", texto: "Feliz aniversário, {nome}!" } });
  celulaA = (await dbTeste.celula.create({
    data: { igrejaId, nome: "Colinas", latitude: 0, longitude: 0, diaSemana: 3, horario: "20:00", liderNome: "L", liderTelefone: "11900000000" },
  })).id;
});
afterAll(() => dbTeste.$disconnect());

const deps = () => ({ db: dbTeste, whatsapp });
const as9h = (dia: string) => new Date(`${dia}T09:00:00-03:00`);

describe("aniversariantesDoMes", () => {
  it("lista os membros que fazem aniversário no mês, em ordem de dia", async () => {
    await membro("Gustavo", "1990-12-28");
    await membro("Ana", "1985-12-14");
    await membro("Bruno", "1992-11-14");
    await membro("Sem data", null);

    const lista = await aniversariantesDoMes(igrejaId, { mes: "2026-12" }, dbTeste);

    expect(lista.map((a) => `${a.nome} ${a.dia}`)).toEqual(["Ana 14", "Gustavo 28"]);
  });

  it("filtrado por célula, traz só os membros dela (painel do líder)", async () => {
    await membro("Ana", "1985-12-14", { celula: celulaA });
    await membro("Gustavo", "1990-12-28");

    const lista = await aniversariantesDoMes(igrejaId, { mes: "2026-12", celulaId: celulaA }, dbTeste);
    expect(lista.map((a) => a.nome)).toEqual(["Ana"]);
  });
});

describe("processarParabens", () => {
  it("às 9h manda parabéns a quem faz aniversário hoje", async () => {
    await membro("Ana", "1985-12-14");
    await membro("Gustavo", "1990-12-28");

    expect(await processarParabens(igrejaId, as9h("2026-12-14"), deps())).toEqual({ enviados: 1 });
    expect(enviados).toEqual([{ para: "5511910000001", texto: `Feliz aniversário, Ana!\n\n${RODAPE_PADRAO}` }]);
  });

  it("usa o dia de Brasília: 01h UTC do dia 15 ainda é dia 14", async () => {
    await membro("Ana", "1985-12-14");
    expect(await processarParabens(igrejaId, new Date("2026-12-15T01:00:00Z"), deps())).toEqual({ enviados: 1 });
  });

  it("não manda para quem pediu para não receber nem para quem não é membro", async () => {
    await membro("Ana", "1985-12-14", { optOutEm: new Date() });
    await membro("Visitante", "1990-12-14", { status: "novo" });

    expect(await processarParabens(igrejaId, as9h("2026-12-14"), deps())).toEqual({ enviados: 0 });
  });

  it("rodar duas vezes no mesmo dia não repete; no ano seguinte manda de novo", async () => {
    await membro("Ana", "1985-12-14");
    await processarParabens(igrejaId, as9h("2026-12-14"), deps());

    expect(await processarParabens(igrejaId, as9h("2026-12-14"), deps())).toEqual({ enviados: 0 });
    expect(await processarParabens(igrejaId, as9h("2027-12-14"), deps())).toEqual({ enviados: 1 });
  });

  it("nascido em 29/02 recebe em 28/02 nos anos não bissextos", async () => {
    await membro("Leap", "2000-02-29");

    expect(await processarParabens(igrejaId, as9h("2027-02-28"), deps())).toEqual({ enviados: 1 });
    expect(await processarParabens(igrejaId, as9h("2028-02-28"), deps())).toEqual({ enviados: 0 });
    expect(await processarParabens(igrejaId, as9h("2028-02-29"), deps())).toEqual({ enviados: 1 });
  });
});

describe("processarParabens e LGPD", () => {
  it("membro sem consentimento registrado (ex.: importado) não recebe mensagem, mas aparece na lista", async () => {
    await membro("Importada", "1985-12-14", { semConsentimento: true });

    expect(await processarParabens(igrejaId, as9h("2026-12-14"), deps())).toEqual({ enviados: 0 });
    expect((await aniversariantesDoMes(igrejaId, { mes: "2026-12" }, dbTeste)).map((a) => a.nome)).toEqual(["Importada"]);
  });
});
