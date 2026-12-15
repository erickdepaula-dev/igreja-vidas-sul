import type { PrismaClient } from "../generated/prisma/client";
import type { StatusPessoa } from "../generated/prisma/enums";
import { pode, type Ator } from "../acesso/pode";

/** Passos que o líder marca depois do encaminhamento ("novo" é o inicial). */
const PASSOS_DO_LIDER: readonly StatusPessoa[] = ["contatado", "foi_a_celula", "proposto_membro"];

/** O líder vai até "proposto a membro"; confirmar como membro é do pastor (PRD 3.1). */
export function passosDoVisitante(ator: Ator): readonly StatusPessoa[] {
  return pode(ator, "dashboard:ver") ? [...PASSOS_DO_LIDER, "membro"] : PASSOS_DO_LIDER;
}

export type ResultadoStatus = { ok: true } | { ok: false; erro: "sem_permissao" | "status_invalido" | "nao_encontrado" };

/**
 * O líder atualiza o acompanhamento de um visitante encaminhado à célula dele.
 * Tirar do "novo" encerra o alerta de 72h. Virar "membro" já o coloca na célula.
 */
export async function atualizarStatusVisitante(
  ator: Ator,
  celulaId: string,
  pessoaId: string,
  status: StatusPessoa,
  hoje: string,
  db: PrismaClient,
): Promise<ResultadoStatus> {
  if (!pode(ator, "celula:editar", celulaId)) return { ok: false, erro: "sem_permissao" };
  if (!passosDoVisitante(ator).includes(status)) return { ok: false, erro: "status_invalido" };
  const enc = await db.encaminhamento.findFirst({ where: { pessoaId, celulaId, canceladoEm: null } });
  if (!enc) return { ok: false, erro: "nao_encontrado" };

  await db.$transaction(async (tx) => {
    const pessoa = await tx.pessoa.findUniqueOrThrow({ where: { id: pessoaId } });
    await tx.pessoa.update({
      where: { id: pessoaId },
      data: { status, ...(status === "membro" && !pessoa.membroDesde ? { membroDesde: new Date(`${hoje}T00:00:00Z`) } : {}) },
    });
    if (status === "membro") {
      await tx.celulaMembro.deleteMany({ where: { pessoaId, celulaId: { not: celulaId } } });
      await tx.celulaMembro.upsert({
        where: { celulaId_pessoaId: { celulaId, pessoaId } },
        create: { celulaId, pessoaId },
        update: {},
      });
    }
  });
  return { ok: true };
}

/** Membro importado sem aceite: o líder confirma que a pessoa autorizou mensagens (guarda quem registrou). */
export async function registrarAceiteMembro(
  ator: Ator,
  usuarioId: string,
  celulaId: string,
  pessoaId: string,
  agora: Date,
  db: PrismaClient,
): Promise<boolean> {
  if (!pode(ator, "celula:editar", celulaId)) return false;
  const r = await db.pessoa.updateMany({
    where: { id: pessoaId, consentimentoEm: null, celulas: { some: { celulaId } } },
    data: { consentimentoEm: agora, consentimentoPor: usuarioId },
  });
  return r.count === 1;
}
