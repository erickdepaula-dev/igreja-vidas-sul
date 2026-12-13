import type { PrismaClient } from "../generated/prisma/client";
import { pode, type Ator } from "../acesso/pode";

/** diaSemana: 0 = domingo … 6 = sábado; horario: "HH:MM" (24h). */
export type HorarioCelula = { diaSemana: number; horario: string };

export const HORARIO = /^([01]\d|2[0-3]):[0-5]\d$/;

/** O líder define o dia e o horário fixos da própria célula (o pastor também pode). */
export async function definirHorarioCelula(
  ator: Ator,
  celulaId: string,
  valor: HorarioCelula,
  db: PrismaClient,
): Promise<{ ok: true } | { ok: false; erro: "sem_permissao" | "horario_invalido" }> {
  if (!pode(ator, "celula:editar", celulaId)) return { ok: false, erro: "sem_permissao" };
  if (!Number.isInteger(valor.diaSemana) || valor.diaSemana < 0 || valor.diaSemana > 6 || !HORARIO.test(valor.horario)) {
    return { ok: false, erro: "horario_invalido" };
  }
  await db.celula.update({ where: { id: celulaId }, data: { diaSemana: valor.diaSemana, horario: valor.horario } });
  return { ok: true };
}

export async function horarioDaCelula(celulaId: string, db: PrismaClient): Promise<HorarioCelula> {
  return db.celula.findUniqueOrThrow({ where: { id: celulaId }, select: { diaSemana: true, horario: true } });
}
