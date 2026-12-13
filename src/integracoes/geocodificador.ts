import type { Geocodificador } from "../visitantes/cadastrarVisitante";

// Identificação genérica exigida pela política de uso do Nominatim (sem dados pessoais).
const USER_AGENT = "IgrejaVidasSul/1.0 (sistema de gestao de celulas)";

type RespostaViaCep = { logradouro?: string; bairro?: string; localidade?: string; uf?: string; erro?: boolean | string };
type RespostaNominatim = { lat: string; lon: string }[];

/** ViaCEP completa o endereço; Nominatim (OpenStreetMap) devolve a coordenada. */
export const geocodificarViaCepNominatim: Geocodificador = async (cep, numero) => {
  try {
    const via = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: AbortSignal.timeout(5000) });
    if (!via.ok) return null;
    const end = (await via.json()) as RespostaViaCep;
    if (end.erro || !end.localidade) return null;

    const consulta = new URLSearchParams({
      street: `${numero} ${end.logradouro ?? ""}`.trim(),
      city: end.localidade, state: end.uf ?? "", country: "Brasil", postalcode: cep,
      format: "json", limit: "1",
    });
    const geo = await fetch(`https://nominatim.openstreetmap.org/search?${consulta}`, {
      headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(8000),
    });
    if (!geo.ok) return null;
    const [ponto] = (await geo.json()) as RespostaNominatim;
    if (!ponto) return null;

    return {
      logradouro: end.logradouro ?? "", bairro: end.bairro ?? "", cidade: end.localidade,
      coord: { lat: Number(ponto.lat), lng: Number(ponto.lon) },
    };
  } catch {
    return null; // fora do ar ou lento: o visitante vai para a fila "sem célula"
  }
};
