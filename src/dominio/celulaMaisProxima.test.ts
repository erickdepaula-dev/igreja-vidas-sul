import { describe, expect, it } from "vitest";
import { celulaMaisProxima } from "./celulaMaisProxima";

// Coordenadas reais em São Paulo; distâncias de referência calculadas
// independentemente (calculadora de grande círculo, raio 6371 km).
const praçaDaSé = { lat: -23.5503, lng: -46.6339 };
const avenidaPaulista = { lat: -23.5614, lng: -46.6559 }; // ~2,57 km da Sé
const ibirapuera = { lat: -23.5874, lng: -46.6576 }; // ~4,79 km da Sé

describe("celulaMaisProxima", () => {
  it("retorna a célula mais próxima dentro do raio, com a distância", () => {
    const resultado = celulaMaisProxima(praçaDaSé, [
      { id: "ibirapuera", coord: ibirapuera },
      { id: "paulista", coord: avenidaPaulista },
    ], 3);

    expect(resultado?.id).toBe("paulista");
    expect(resultado?.distanciaKm).toBeCloseTo(2.57, 1);
  });

  it("retorna null quando nenhuma célula está dentro do raio", () => {
    expect(celulaMaisProxima(praçaDaSé, [{ id: "ibirapuera", coord: ibirapuera }], 3)).toBeNull();
  });

  it("retorna null quando não há células", () => {
    expect(celulaMaisProxima(praçaDaSé, [], 3)).toBeNull();
  });

  it("inclui célula exatamente no mesmo ponto (distância zero)", () => {
    const r = celulaMaisProxima(praçaDaSé, [{ id: "se", coord: praçaDaSé }], 3);
    expect(r).toEqual({ id: "se", distanciaKm: 0 });
  });
});
