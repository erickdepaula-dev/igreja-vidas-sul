import type { PrismaClient } from "../generated/prisma/client";
import { pode, type Ator } from "../acesso/pode";
import { lerData } from "../importacao/importarMembros";

/** Cônjuge: ninguém, alguém da célula (vínculo nos dois cadastros) ou só o nome. */
export type ConjugeInformado = { tipo: "nenhum" } | { tipo: "pessoa"; pessoaId: string } | { tipo: "nome"; nome: string };

export type DadosCadastro = { nascimento: string; batismo: string; conjuge: ConjugeInformado };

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
  const batismo = lerData(dados.batismo);
  if (batismo === "invalida" || (batismo && batismo > agora)) return { ok: false, erro: "batismo_invalido" };

  const c = dados.conjuge;
  let conjugeId: string | null = null;
  let conjugeNome: string | null = null;
  if (c.tipo === "pessoa") {
    if (c.pessoaId === pessoaId || !(await daCelula(c.pessoaId))) return { ok: false, erro: "conjuge_invalido" };
    conjugeId = c.pessoaId;
  } else if (c.tipo === "nome") {
    conjugeNome = c.nome.trim();
    if (!conjugeNome) return { ok: false, erro: "conjuge_invalido" };
  }

  await db.$transaction(async (tx) => {
    // Desfaz o vínculo antigo do outro lado, se o cônjuge mudou.
    if (pessoa.conjugeId && pessoa.conjugeId !== conjugeId) {
      await tx.pessoa.updateMany({ where: { id: pessoa.conjugeId, conjugeId: pessoaId }, data: { conjugeId: null } });
    }
    await tx.pessoa.update({
      where: { id: pessoaId },
      data: { dataNascimento: nascimento, batismoEm: batismo, conjugeId, conjugeNome, cadastroCompletoEm: agora },
    });
    // O cônjuge cadastrado passa a apontar de volta, se ainda não tiver outro.
    if (conjugeId) {
      await tx.pessoa.updateMany({ where: { id: conjugeId, conjugeId: null }, data: { conjugeId: pessoaId, conjugeNome: null } });
    }
  });
  return { ok: true };
}
