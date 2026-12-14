import type { PrismaClient } from "../generated/prisma/client";
import { pode, type Ator } from "../acesso/pode";
import { distanciaKm } from "../dominio/celulaMaisProxima";

export type VisitanteSemCelula = {
  pessoaId: string;
  nome: string;
  telefone: string;
  bairro: string | null;
  cidade: string | null;
  semEndereco: boolean;
  desde: Date;
};

/** Visitantes que o sistema não conseguiu encaminhar (sem célula a até 3 km ou endereço não localizado). */
export async function visitantesSemCelula(ator: Ator, igrejaId: string, db: PrismaClient): Promise<VisitanteSemCelula[] | null> {
  if (!pode(ator, "dashboard:ver")) return null;
  const lista = await db.encaminhamento.findMany({
    where: { celulaId: null, canceladoEm: null, pessoa: { igrejaId, optOutEm: null, status: { not: "membro" } } },
    include: { pessoa: true },
    orderBy: { criadoEm: "asc" },
  });
  return lista.map((e) => ({
    pessoaId: e.pessoaId, nome: e.pessoa.nome, telefone: e.pessoa.telefone, bairro: e.pessoa.bairro, cidade: e.pessoa.cidade,
    semEndereco: e.pessoa.latitude === null, desde: e.criadoEm,
  }));
}

export type CelulaSugerida = { id: string; nome: string; lider: string; bairro: string | null; distanciaKm: number | null };

/** Células em ordem de distância do visitante (as sem localização vão para o fim). */
export async function celulasParaVisitante(pessoaId: string, igrejaId: string, db: PrismaClient): Promise<CelulaSugerida[]> {
  const [pessoa, celulas] = await Promise.all([
    db.pessoa.findUniqueOrThrow({ where: { id: pessoaId } }),
    db.celula.findMany({ where: { igrejaId } }),
  ]);
  const origem = pessoa.latitude !== null && pessoa.longitude !== null ? { lat: pessoa.latitude, lng: pessoa.longitude } : null;
  return celulas
    .map((c) => ({
      id: c.id, nome: c.nome, lider: c.liderNome, bairro: c.bairro,
      distanciaKm: origem && c.latitude !== null && c.longitude !== null ? distanciaKm(origem, { lat: c.latitude, lng: c.longitude }) : null,
    }))
    .sort((a, b) => (a.distanciaKm ?? Infinity) - (b.distanciaKm ?? Infinity) || a.nome.localeCompare(b.nome));
}

/**
 * O pastor indica a célula. O prazo de 72h do líder conta a partir de agora,
 * e o despachante manda o aviso ao líder (se as boas-vindas já saíram).
 */
export async function indicarCelula(
  ator: Ator,
  igrejaId: string,
  pessoaId: string,
  celulaId: string,
  agora: Date,
  db: PrismaClient,
): Promise<{ ok: true } | { ok: false; erro: "sem_permissao" | "nao_encontrado" }> {
  if (!pode(ator, "dashboard:ver")) return { ok: false, erro: "sem_permissao" };
  const [celula, encaminhamento] = await Promise.all([
    db.celula.findFirst({ where: { id: celulaId, igrejaId } }),
    db.encaminhamento.findFirst({ where: { pessoaId, canceladoEm: null, pessoa: { igrejaId } }, include: { pessoa: true } }),
  ]);
  if (!celula || !encaminhamento) return { ok: false, erro: "nao_encontrado" };
  const p = encaminhamento.pessoa;
  const distancia =
    p.latitude !== null && p.longitude !== null && celula.latitude !== null && celula.longitude !== null
      ? distanciaKm({ lat: p.latitude, lng: p.longitude }, { lat: celula.latitude, lng: celula.longitude })
      : null;
  await db.encaminhamento.update({ where: { id: encaminhamento.id }, data: { celulaId, distanciaKm: distancia, criadoEm: agora } });
  return { ok: true };
}
