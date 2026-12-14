export type Coordenada = { lat: number; lng: number };
export type CelulaComLocal = { id: string; coord: Coordenada };
export type CelulaEncontrada = { id: string; distanciaKm: number };

const RAIO_TERRA_KM = 6371;

export function distanciaKm(a: Coordenada, b: Coordenada): number {
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * RAIO_TERRA_KM * Math.asin(Math.sqrt(h));
}

/** Célula mais próxima do ponto, até `raioKm` (inclusive). Nenhuma → null. */
export function celulaMaisProxima(
  ponto: Coordenada,
  celulas: readonly CelulaComLocal[],
  raioKm: number,
): CelulaEncontrada | null {
  let melhor: CelulaEncontrada | null = null;
  for (const celula of celulas) {
    const d = distanciaKm(ponto, celula.coord);
    if (d <= raioKm && (melhor === null || d < melhor.distanciaKm)) {
      melhor = { id: celula.id, distanciaKm: d };
    }
  }
  return melhor;
}
