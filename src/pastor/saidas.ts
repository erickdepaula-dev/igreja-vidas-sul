import type { PrismaClient } from "../generated/prisma/client";
import { pode, type Ator } from "../acesso/pode";
import { telefoneLegivel } from "../mensagens/whatsapp";

export type Saida = { pessoaId: string; nome: string; telefone: string; celula: string | null; em: Date; nova: boolean };

/** Aba "Saídas": quem respondeu SAIR, mais recentes primeiro; `novas` alimenta o contador do menu. */
export async function saidas(
  ator: Ator,
  igrejaId: string,
  db: PrismaClient,
): Promise<{ ok: true; novas: number; lista: Saida[] } | { ok: false; erro: "sem_permissao" }> {
  if (!pode(ator, "dashboard:ver")) return { ok: false, erro: "sem_permissao" };
  const pessoas = await db.pessoa.findMany({
    where: { igrejaId, optOutEm: { not: null } },
    include: { celulas: { include: { celula: true }, take: 1 } },
    orderBy: { optOutEm: "desc" },
  });
  const lista = pessoas.map((p) => ({
    pessoaId: p.id,
    nome: p.nome,
    telefone: telefoneLegivel(p.telefone),
    celula: p.celulas[0]?.celula.nome ?? null,
    em: p.optOutEm ?? new Date(0),
    nova: p.optOutVistoEm === null,
  }));
  return { ok: true, novas: lista.filter((s) => s.nova).length, lista };
}

export async function marcarSaidasComoVistas(ator: Ator, igrejaId: string, db: PrismaClient): Promise<void> {
  if (!pode(ator, "dashboard:ver")) return;
  await db.pessoa.updateMany({
    where: { igrejaId, optOutEm: { not: null }, optOutVistoEm: null },
    data: { optOutVistoEm: new Date() },
  });
}
