import { describe, expect, it } from "vitest";
import { pode, type Ator } from "./pode";

const ator = (papeis: Ator["papeis"], celulasLideradas: string[] = []): Ator => ({ papeis, celulasLideradas });

describe("pode", () => {
  it("pastor pode tudo", () => {
    const p = ator(["pastor"]);
    expect(pode(p, "dashboard:ver")).toBe(true);
    expect(pode(p, "permissoes:gerenciar")).toBe(true);
    expect(pode(p, "financeiro:lancar")).toBe(true);
    expect(pode(p, "celula:ver", "qualquer-celula")).toBe(true);
  });

  it("diácono cadastra e vê visitantes do dia, mas não vê dashboard nem financeiro", () => {
    const d = ator(["diacono"]);
    expect(pode(d, "visitante:cadastrar")).toBe(true);
    expect(pode(d, "visitante:ver_do_dia")).toBe(true);
    expect(pode(d, "dashboard:ver")).toBe(false);
    expect(pode(d, "financeiro:ver")).toBe(false);
  });

  it("líder vê e marca presença só na célula que lidera", () => {
    const l = ator(["lider"], ["celula-a"]);
    expect(pode(l, "celula:ver", "celula-a")).toBe(true);
    expect(pode(l, "celula:marcar_presenca", "celula-a")).toBe(true);
    expect(pode(l, "celula:ver", "celula-b")).toBe(false);
    expect(pode(l, "visitante:cadastrar")).toBe(false);
  });

  it("papel de líder sem célula vinculada não dá acesso a célula nenhuma", () => {
    expect(pode(ator(["lider"]), "celula:ver", "celula-a")).toBe(false);
  });

  it("papéis se somam: líder + diácono + financeiro", () => {
    const x = ator(["lider", "diacono", "financeiro_ver"], ["celula-a"]);
    expect(pode(x, "celula:ver", "celula-a")).toBe(true);
    expect(pode(x, "visitante:cadastrar")).toBe(true);
    expect(pode(x, "financeiro:ver")).toBe(true);
    expect(pode(x, "financeiro:lancar")).toBe(false);
    expect(pode(x, "dashboard:ver")).toBe(false);
  });

  it("quem lança no financeiro também vê o financeiro", () => {
    expect(pode(ator(["financeiro_lancar"]), "financeiro:ver")).toBe(true);
  });

  it("ação de célula sem informar a célula é negada", () => {
    expect(pode(ator(["lider"], ["celula-a"]), "celula:ver")).toBe(false);
  });
});
