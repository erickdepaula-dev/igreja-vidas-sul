import type { PrismaClient } from "../generated/prisma/client";
import { pode, type Ator } from "../acesso/pode";
import { lerData } from "../importacao/importarMembros";
import { normalizarTelefone } from "../visitantes/cadastrarVisitante";

/** A caixa "a pessoa autorizou receber mensagens" vem marcada no formulário do líder. */
export const CONSENTIMENTO_PADRAO = true;

export type NovoMembroDoLider = { nome: string; telefone: string; nascimento: string; consentimento: boolean };

export async function cadastrarMembroPeloLider(
  ator: Ator,
  usuarioId: string,
  celulaId: string,
  dados: NovoMembroDoLider,
  db: PrismaClient,
): Promise<{ ok: true } | { ok: false; erro: "sem_permissao" | "telefone_invalido" | "dados_invalidos" }> {
  if (!pode(ator, "celula:editar", celulaId)) return { ok: false, erro: "sem_permissao" };
  const telefone = normalizarTelefone(dados.telefone);
  if (!telefone) return { ok: false, erro: "telefone_invalido" };
  const nome = dados.nome.trim();
  const nascimento = lerData(dados.nascimento);
  if (!nome || nascimento === "invalida") return { ok: false, erro: "dados_invalidos" };

  const celula = await db.celula.findUniqueOrThrow({ where: { id: celulaId } });
  // Registra quem confirmou o aceite: prova de consentimento (LGPD).
  const consentimento = dados.consentimento ? { consentimentoEm: new Date(), consentimentoPor: usuarioId } : {};
  const campos = { nome, status: "membro" as const, ...consentimento, ...(nascimento ? { dataNascimento: nascimento } : {}) };

  await db.$transaction(async (tx) => {
    const pessoa = await tx.pessoa.upsert({
      where: { igrejaId_telefone: { igrejaId: celula.igrejaId, telefone } },
      create: { igrejaId: celula.igrejaId, telefone, ...campos },
      update: campos,
    });
    await tx.celulaMembro.deleteMany({ where: { pessoaId: pessoa.id, celulaId: { not: celulaId } } });
    await tx.celulaMembro.upsert({
      where: { celulaId_pessoaId: { celulaId, pessoaId: pessoa.id } },
      create: { celulaId, pessoaId: pessoa.id },
      update: {},
    });
  });
  return { ok: true };
}
