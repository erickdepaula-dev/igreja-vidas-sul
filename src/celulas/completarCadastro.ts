import type { PrismaClient } from "../generated/prisma/client";
import { pode, type Ator } from "../acesso/pode";
import { lerData } from "../importacao/importarMembros";
import { camposConjuge, gravarConjuge, lerBatismo, type ConjugeInformado } from "../pessoas/conjuge";

export type { ConjugeInformado };

/** `batizado`: "sim" ou "nao" (obrigatório para o líder); `batismo`: data opcional. */
export type DadosCadastro = { nascimento: string; batizado: string; batismo: string; conjuge: ConjugeInformado };

export type ResultadoCadastro =
  | { ok: true }
  | { ok: false; erro: "sem_permissao" | "nao_encontrado" | "nascimento_invalido" | "batismo_invalido" | "conjuge_invalido" };

/** Membros da célula com o cadastro ainda por completar (tarefa do líder). */
export async function cadastrosPendentes(celulaId: string, db: PrismaClient) {
  return db.pessoa.findMany({
    where: { status: "membro", cadastroCompletoEm: null, celulas: { some: { celulaId } } },
    select: { id: true, nome: true },
    orderBy: { nome: "asc" },
  });
}

/** O líder completa nascimento, batismo e cônjuge de um membro da própria célula. */
export async function completarCadastro(
  ator: Ator,
  celulaId: string,
  pessoaId: string,
  dados: DadosCadastro,
  agora: Date,
  db: PrismaClient,
): Promise<ResultadoCadastro> {
  if (!pode(ator, "celula:editar", celulaId)) return { ok: false, erro: "sem_permissao" };
  const daCelula = (id: string) => db.pessoa.findFirst({ where: { id, celulas: { some: { celulaId } } } });
  const pessoa = await daCelula(pessoaId);
  if (!pessoa) return { ok: false, erro: "nao_encontrado" };

  const nascimento = lerData(dados.nascimento);
  if (!nascimento || nascimento === "invalida" || nascimento > agora) return { ok: false, erro: "nascimento_invalido" };
  const batismo = dados.batizado ? lerBatismo(dados.batizado, dados.batismo, agora) : null;
  if (!batismo) return { ok: false, erro: "batismo_invalido" };

  const conjuge = camposConjuge(pessoaId, dados.conjuge);
  // O líder só vincula alguém da própria célula.
  if (!conjuge || (conjuge.conjugeId && !(await daCelula(conjuge.conjugeId)))) return { ok: false, erro: "conjuge_invalido" };

  await db.$transaction(async (tx) => {
    await tx.pessoa.update({ where: { id: pessoaId }, data: { dataNascimento: nascimento, ...batismo, cadastroCompletoEm: agora } });
    await gravarConjuge(tx, pessoaId, pessoa.conjugeId, conjuge);
  });
  return { ok: true };
}
