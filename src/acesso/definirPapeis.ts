import type { PrismaClient } from "../generated/prisma/client";
import type { Papel } from "../generated/prisma/enums";
import { pode, type Ator } from "./pode";

export async function carregarAtor(usuarioId: string, db: PrismaClient): Promise<Ator> {
  const u = await db.usuario.findUniqueOrThrow({
    where: { id: usuarioId },
    include: { papeis: true, celulas: true },
  });
  // Conta sem acesso não tem papel nenhum (defesa extra além do bloqueio no login).
  if (!u.ativo) return { papeis: [], celulasLideradas: [] };
  return { papeis: u.papeis.map((p) => p.papel), celulasLideradas: u.celulas.map((c) => c.celulaId) };
}

export type ResultadoPapeis = { ok: true } | { ok: false; erro: "sem_permissao" | "ultimo_pastor" };

/** Substitui os papéis do alvo. Só pastor altera; a igreja nunca fica sem pastor; tudo é auditado. */
export async function definirPapeis(
  atorId: string,
  alvoId: string,
  papeis: readonly Papel[],
  db: PrismaClient,
): Promise<ResultadoPapeis> {
  if (!pode(await carregarAtor(atorId, db), "permissoes:gerenciar")) return { ok: false, erro: "sem_permissao" };

  const alvo = await db.usuario.findUniqueOrThrow({ where: { id: alvoId }, include: { papeis: true } });
  const atuais = alvo.papeis.map((p) => p.papel);
  const novos = [...new Set(papeis)];

  if (atuais.includes("pastor") && !novos.includes("pastor")) {
    const pastores = await db.usuarioPapel.count({
      where: { papel: "pastor", usuario: { igrejaId: alvo.igrejaId } },
    });
    if (pastores <= 1) return { ok: false, erro: "ultimo_pastor" };
  }

  const concedidos = novos.filter((p) => !atuais.includes(p));
  const removidos = atuais.filter((p) => !novos.includes(p));
  if (concedidos.length === 0 && removidos.length === 0) return { ok: true };

  await db.$transaction([
    db.usuarioPapel.deleteMany({ where: { usuarioId: alvoId, papel: { in: removidos } } }),
    db.usuarioPapel.createMany({ data: concedidos.map((papel) => ({ usuarioId: alvoId, papel })) }),
    db.auditoriaPermissao.create({ data: { igrejaId: alvo.igrejaId, atorId, alvoId, concedidos, removidos } }),
  ]);
  return { ok: true };
}

export function historicoPermissoes(alvoId: string, db: PrismaClient) {
  return db.auditoriaPermissao.findMany({ where: { alvoId }, orderBy: { em: "desc" } });
}
