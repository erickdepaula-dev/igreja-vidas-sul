import { describe, expect, it } from "vitest";
import { lerValorEmCentavos } from "./lancamentos";

describe("lerValorEmCentavos", () => {
  it.each([
    ["50", 5000],
    ["50,5", 5050],
    ["1.234,56", 123456],
    ["1234.56", 123456],
    ["1,234.56", 123456],
    ["R$ 1.000", 100000],
    ["0,10", 10],
  ])("%s → %i", (texto, esperado) => {
    expect(lerValorEmCentavos(texto)).toBe(esperado);
  });

  it.each(["", "abc", "0", "-10", "0,00", "1,2,3a"])("rejeita %s", (texto) => {
    expect(lerValorEmCentavos(texto)).toBeNull();
  });
});
