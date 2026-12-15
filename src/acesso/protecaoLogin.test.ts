import { describe, expect, it } from "vitest";
import { criarProtecaoLogin, ipDaRequisicao } from "./protecaoLogin";

describe("ipDaRequisicao", () => {
  it("usa o x-real-ip gravado pelo proxy da VPS", () => {
    expect(ipDaRequisicao(new Headers({ "x-real-ip": "203.0.113.9", "x-forwarded-for": "6.6.6.6" }))).toBe("203.0.113.9");
  });

  it("no x-forwarded-for, ignora o que o cliente inventou e usa o último salto (o do proxy)", () => {
    expect(ipDaRequisicao(new Headers({ "x-forwarded-for": "6.6.6.6, 203.0.113.9" }))).toBe("203.0.113.9");
  });

  it("sem cabeçalho, usa um valor fixo (todos sem IP dividem o mesmo limite)", () => {
    expect(ipDaRequisicao(new Headers())).toBe("desconhecido");
  });
});

describe("proteção do login", () => {
  const minuto = 60_000;
  const nova = () => criarProtecaoLogin({ falhasPorConta: 5, falhasPorIp: 20, janelaMs: 15 * minuto });

  it("bloqueia a conta depois de 5 senhas erradas, mesmo vindo de IPs diferentes", () => {
    const p = nova();
    for (let i = 0; i < 5; i++) {
      expect(p.podeTentar(`10.0.0.${i}`, "pastor", 0)).toBe(true);
      p.registrarFalha(`10.0.0.${i}`, "pastor", 0);
    }
    expect(p.podeTentar("10.0.0.99", "pastor", 0)).toBe(false);
    expect(p.podeTentar("10.0.0.99", "lider", 0)).toBe(true);
  });

  it("libera de novo depois de 15 minutos", () => {
    const p = nova();
    for (let i = 0; i < 5; i++) p.registrarFalha("1.1.1.1", "pastor", 0);
    expect(p.podeTentar("1.1.1.1", "pastor", 15 * minuto)).toBe(true);
  });

  it("bloqueia o IP que erra 20 vezes trocando de conta", () => {
    const p = nova();
    for (let i = 0; i < 20; i++) p.registrarFalha("9.9.9.9", `conta${i}`, 0);
    expect(p.podeTentar("9.9.9.9", "outra", 0)).toBe(false);
  });

  it("login certo zera as falhas da conta", () => {
    const p = nova();
    for (let i = 0; i < 4; i++) p.registrarFalha("1.1.1.1", "pastor", 0);
    p.registrarSucesso("pastor");
    for (let i = 0; i < 4; i++) p.registrarFalha("1.1.1.1", "pastor", 0);
    expect(p.podeTentar("1.1.1.1", "pastor", 0)).toBe(true);
  });

  it("a conta é a mesma com maiúsculas ou espaços diferentes", () => {
    const p = nova();
    for (let i = 0; i < 5; i++) p.registrarFalha("1.1.1.1", " Pastor ", 0);
    expect(p.podeTentar("2.2.2.2", "pastor", 0)).toBe(false);
  });
});
