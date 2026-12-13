import type { PrismaClient } from "../generated/prisma/client";
import { pode, type Ator } from "../acesso/pode";
import type { Coordenada } from "../dominio/celulaMaisProxima";
import type { Geocodificador } from "../visitantes/cadastrarVisitante";

export type EnderecoCelula = { cep: string; numero: string };

export type ResultadoEndereco =
  | { ok: true; bairro: string }
  | { ok: false; erro: "sem_permissao" | "cep_invalido" | "endereco_nao_localizado" };

/** O líder informa o endereço da célula (em geral a casa dele); o sistema localiza no mapa. */
export async function definirEnderecoCelula(
  ator: Ator,
  celulaId: string,
  endereco: EnderecoCelula,
  deps: { db: PrismaClient; geocodificar: Geocodificador },
): Promise<ResultadoEndereco> {
  if (!pode(ator, "celula:editar", celulaId)) return { ok: false, erro: "sem_permissao" };
  const cep = endereco.cep.replace(/\D/g, "");
  if (cep.length !== 8) return { ok: false, erro: "cep_invalido" };

  const numero = endereco.numero.trim();
  const local = await deps.geocodificar(cep, numero);
  if (!local) return { ok: false, erro: "endereco_nao_localizado" };

  await deps.db.celula.update({
    where: { id: celulaId },
    data: {
      cep, numero, logradouro: local.logradouro, bairro: local.bairro, cidade: local.cidade,
      latitude: local.coord.lat, longitude: local.coord.lng,
    },
  });
  return { ok: true, bairro: local.bairro };
}

export async function localDaCelula(
  celulaId: string,
  db: PrismaClient,
): Promise<{ coord: Coordenada | null; bairro: string | null }> {
  const c = await db.celula.findUniqueOrThrow({ where: { id: celulaId } });
  const coord = c.latitude !== null && c.longitude !== null ? { lat: c.latitude, lng: c.longitude } : null;
  return { coord, bairro: c.bairro };
}
