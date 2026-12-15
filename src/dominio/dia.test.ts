import { describe, expect, it } from "vitest";
import { diaValido } from "./dia";

describe("diaValido (YYYY-MM-DD)", () => {
  it.each(["2026-02-28", "2028-02-29", "2026-12-31", "2026-01-01"])("aceita %s", (dia) => {
    expect(diaValido(dia)).toBe(true);
  });

  it.each(["2026-02-31", "2027-02-29", "2026-04-31", "2026-13-01", "2026-00-10", "2026-1-5", "16/12/2026", "", "abc"])(
    "recusa %s (o JavaScript empurraria para outro dia)",
    (dia) => {
      expect(diaValido(dia)).toBe(false);
    },
  );
});
