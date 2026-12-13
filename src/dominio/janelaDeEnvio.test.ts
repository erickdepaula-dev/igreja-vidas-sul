import { describe, expect, it } from "vitest";
import { proximoHorarioEnvio } from "./janelaDeEnvio";

// Horários escritos no fuso de Brasília (-03:00), o mesmo da igreja.
const em = (iso: string) => new Date(iso);

describe("proximoHorarioEnvio (janela 9h–20h, America/Sao_Paulo)", () => {
  it("mantém o horário quando já está dentro da janela", () => {
    expect(proximoHorarioEnvio(em("2026-12-13T15:30:00-03:00"))).toEqual(em("2026-12-13T15:30:00-03:00"));
  });

  it("mantém exatamente 9h e exatamente 20h", () => {
    expect(proximoHorarioEnvio(em("2026-12-13T09:00:00-03:00"))).toEqual(em("2026-12-13T09:00:00-03:00"));
    expect(proximoHorarioEnvio(em("2026-12-13T20:00:00-03:00"))).toEqual(em("2026-12-13T20:00:00-03:00"));
  });

  it("antes das 9h adia para as 9h do mesmo dia", () => {
    expect(proximoHorarioEnvio(em("2026-12-13T06:45:00-03:00"))).toEqual(em("2026-12-13T09:00:00-03:00"));
  });

  it("depois das 20h adia para as 9h do dia seguinte", () => {
    expect(proximoHorarioEnvio(em("2026-12-13T20:01:00-03:00"))).toEqual(em("2026-12-14T09:00:00-03:00"));
  });

  it("vira o mês e o ano corretamente", () => {
    expect(proximoHorarioEnvio(em("2026-12-31T23:10:00-03:00"))).toEqual(em("2027-01-01T09:00:00-03:00"));
  });

  it("usa o fuso da igreja, não o UTC (01h UTC = 22h em Brasília)", () => {
    expect(proximoHorarioEnvio(em("2026-12-14T01:00:00Z"))).toEqual(em("2026-12-14T09:00:00-03:00"));
  });
});
