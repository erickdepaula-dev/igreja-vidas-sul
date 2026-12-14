import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { celulaMaisProxima } from "../dominio/celulaMaisProxima";
import { definirEnderecoCelula, localDaCelula } from "../celulas/enderecoCelula";
import { dbTeste, limparBanco } from "../teste/db";
import { aceitarConviteLider, gerarConviteLider } from "./conviteLider";
import { carregarAtor } from "./definirPapeis";
import { criarAuth } from "../lib/auth";
import { pode, type Ator } from "./pode";

const pastor: Ator = { papeis: ["pastor"], celulasLideradas: [] };
const agora = new Date("2026-12-13T10:00:00-03:00");
const umDia = 86_400_000;
let igrejaId: string;

beforeEach(async () => {
  await limparBanco();
  igrejaId = (await dbTeste.igreja.create({ data: { nome: "Vidas Sul" } })).id;
});
afterAll(() => dbTeste.$disconnect());

const dadosRui = {
  nome: "Rui Costa", email: "rui@exemplo.com", telefone: "(11) 93333-0000", senha: "senha-forte-123",
  nomeCelula: "Célula Colinas", diaSemana: 3, horario: "20:00",
};

async function convite() {
  const r = await gerarConviteLider(pastor, igrejaId, "pastor-1", agora, dbTeste);
  if (!r.ok) throw new Error("convite não gerado");
  return r.token;
}

describe("convite de líder", () => {
  it("o líder se cadastra pelo link e já sai com a própria célula", async () => {
    const r = await aceitarConviteLider(await convite(), dadosRui, agora, dbTeste);
    if (!r.ok) throw new Error(r.erro);

    const ator = await carregarAtor(r.usuarioId, dbTeste);
    expect(ator.papeis).toEqual(["lider"]);
    expect(pode(ator, "celula:editar", r.celulaId)).toBe(true);
    expect(pode(ator, "dashboard:ver")).toBe(false);
  });

  it("depois informa o endereço da célula e ela passa a receber visitantes próximos", async () => {
    const r = await aceitarConviteLider(await convite(), dadosRui, agora, dbTeste);
    if (!r.ok) throw new Error(r.erro);
    const ator = await carregarAtor(r.usuarioId, dbTeste);

    await definirEnderecoCelula(ator, r.celulaId, { cep: "01310-100", numero: "50" }, {
      db: dbTeste,
      geocodificar: async () => ({ logradouro: "R", bairro: "B", cidade: "C", coord: { lat: -23.5614, lng: -46.6559 } }),
    });

    const { coord } = await localDaCelula(r.celulaId, dbTeste);
    expect(coord && celulaMaisProxima({ lat: -23.5503, lng: -46.6339 }, [{ id: r.celulaId, coord }], 3)?.id).toBe(r.celulaId);
  });

  it("o link vale uma vez só", async () => {
    const token = await convite();
    await aceitarConviteLider(token, dadosRui, agora, dbTeste);

    expect(await aceitarConviteLider(token, { ...dadosRui, email: "outro@exemplo.com" }, agora, dbTeste))
      .toEqual({ ok: false, erro: "convite_invalido" });
  });

  it("o link expira em 7 dias", async () => {
    const token = await convite();
    const depois = new Date(agora.getTime() + 7 * umDia + 1);
    expect(await aceitarConviteLider(token, dadosRui, depois, dbTeste)).toEqual({ ok: false, erro: "convite_invalido" });
  });

  it("link inventado não funciona", async () => {
    expect(await aceitarConviteLider("qualquer-coisa", dadosRui, agora, dbTeste)).toEqual({ ok: false, erro: "convite_invalido" });
  });

  it("e-mail já usado é recusado sem gastar o convite", async () => {
    await aceitarConviteLider(await convite(), dadosRui, agora, dbTeste);
    const token = await convite();

    expect(await aceitarConviteLider(token, dadosRui, agora, dbTeste)).toEqual({ ok: false, erro: "email_em_uso" });
    // Telefone também é único: precisa ser outro.
    expect(await aceitarConviteLider(token, { ...dadosRui, email: "novo@exemplo.com" }, agora, dbTeste)).toEqual({ ok: false, erro: "telefone_em_uso" });
    expect((await aceitarConviteLider(token, { ...dadosRui, email: "novo@exemplo.com", telefone: "(11) 94444-0000" }, agora, dbTeste)).ok).toBe(true);
  });

  it.each([
    { nome: " " }, { email: "sem-arroba" }, { telefone: "123" }, { nomeCelula: "" }, { diaSemana: 9 }, { horario: "25:00" }, { senha: "curta" },
  ])("dados inválidos %o são recusados", async (errado) => {
    expect(await aceitarConviteLider(await convite(), { ...dadosRui, ...errado }, agora, dbTeste)).toEqual({ ok: false, erro: "dados_invalidos" });
  });

  it("só o pastor gera convite", async () => {
    const lider: Ator = { papeis: ["lider"], celulasLideradas: [] };
    expect(await gerarConviteLider(lider, igrejaId, "x", agora, dbTeste)).toEqual({ ok: false, erro: "sem_permissao" });
  });
});

describe("login do líder", () => {
  const auth = criarAuth(dbTeste, { secret: "segredo-so-de-teste-com-32-caracteres!!", baseURL: "http://localhost:3000" });

  it("entra com o e-mail e a senha que escolheu no convite", async () => {
    const r = await aceitarConviteLider(await convite(), dadosRui, agora, dbTeste);
    if (!r.ok) throw new Error(r.erro);

    const login = await auth.api.signInEmail({ body: { email: "rui@exemplo.com", password: "senha-forte-123" } });
    expect(login.user.id).toBe(r.usuarioId);
  });

  it("senha errada não entra", async () => {
    await aceitarConviteLider(await convite(), dadosRui, agora, dbTeste);
    await expect(auth.api.signInEmail({ body: { email: "rui@exemplo.com", password: "errada-errada" } })).rejects.toThrow();
  });

  it("ninguém cria conta direto pelo endpoint de cadastro (só por convite)", async () => {
    await expect(auth.api.signUpEmail({ body: { email: "x@exemplo.com", password: "senha-forte-123", name: "X" } })).rejects.toThrow();
  });
});
