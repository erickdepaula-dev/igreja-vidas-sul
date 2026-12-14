import type { PrismaClient } from "../generated/prisma/client";
import { carregarAtor } from "./definirPapeis";
import { pode } from "./pode";

export type ResultadoCelulasLider = { ok: true } | { ok: false; erro: "sem_permissao" | "nao_e_lider" | "celula_invalida" };

/**
 * O pastor escolhe as células que um líder lidera (substitui a lista).
 * Uma célula pode ter mais de um líder; o nome/telefone do líder na célula acompanha quem lidera.
 */
export async function definirCelulasDoLider(atorId: string, alvoId: string, celulaIds: readonly string[], db: PrismaClient): Promise<ResultadoCelulasLider> {
  if (!pode(await carregarAtor(atorId, db), "permissoes:gerenciar")) return { ok: false, erro: "sem_permissao" };
  const alvo = await db.usuario.findUniqueOrThrow({ where: { id: alvoId }, include: { papeis: true, celulas: true } });
  const ids = [...new Set(celulaIds)];
  if (ids.length > 0 && !alvo.papeis.some((p) => p.papel === "lider")) return { ok: false, erro: "nao_e_lider" };
  const validas = await db.celula.count({ where: { id: { in: ids }, igrejaId: alvo.igrejaId } });
  if (validas !== ids.length) return { ok: false, erro: "celula_invalida" };

  const atuais = alvo.celulas.map((c) => c.celulaId);
  const afetadas = [...new Set([...atuais, ...ids])];
  await db.$transaction(async (tx) => {
    await tx.celulaLider.deleteMany({ where: { usuarioId: alvoId, celulaId: { notIn: ids } } });
    await tx.celulaLider.createMany({ data: ids.filter((id) => !atuais.includes(id)).map((celulaId) => ({ celulaId, usuarioId: alvoId })) });
    // Atualiza o nome do líder mostrado na célula (mensagens e listas). Célula que ficou sem líder mantém o último.
    for (const celulaId of afetadas) {
      const lideres = await tx.celulaLider.findMany({ where: { celulaId }, include: { usuario: true }, orderBy: { usuario: { nome: "asc" } } });
      if (lideres.length === 0) continue;
      await tx.celula.update({
        where: { id: celulaId },
        data: {
          liderNome: lideres.map((l) => l.usuario.nome).join(" e "),
          liderTelefone: lideres.find((l) => l.usuario.telefone)?.usuario.telefone ?? "",
        },
      });
    }
  });
  return { ok: true };
}
