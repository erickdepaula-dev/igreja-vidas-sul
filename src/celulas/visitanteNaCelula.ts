import type { PrismaClient } from "../generated/prisma/client";
import { pode, type Ator } from "../acesso/pode";
import { diaValido } from "../dominio/dia";
import { normalizarTelefone } from "../visitantes/cadastrarVisitante";

export type VisitanteNaCelula = {
  celulaId: string;
  /** Dia do encontro, "YYYY-MM-DD". */
  data: string;
  nome: string;
  telefone: string;
  /** A pessoa autorizou receber mensagens da igreja. */
  consentimento: boolean;
};

export type ResultadoVisitanteNaCelula =
  | { ok: true; pessoaId: string; jaCadastrado: boolean }
  | { ok: false; erro: "sem_permissao" | "telefone_invalido" | "dados_invalidos" };

const ACOMPANHAMENTO_INICIAL = ["novo", "contatado"];

/**
 * O líder registra um visitante que apareceu na reunião: a pessoa passa a ser
 * acompanhada por esta célula e já fica com presença no encontro do dia.
 * Membro de outra célula não é movido (só ganha a presença como visitante).
 */
export async function adicionarVisitanteNaCelula(
  ator: Ator,
  usuarioId: string,
  dados: VisitanteNaCelula,
  agora: Date,
  db: PrismaClient,
): Promise<ResultadoVisitanteNaCelula> {
  if (!pode(ator, "celula:marcar_presenca", dados.celulaId)) return { ok: false, erro: "sem_permissao" };
  const nome = dados.nome.trim();
  if (!nome || !diaValido(dados.data)) return { ok: false, erro: "dados_invalidos" };
  const telefone = normalizarTelefone(dados.telefone);
  if (!telefone) return { ok: false, erro: "telefone_invalido" };

  const celula = await db.celula.findUniqueOrThrow({ where: { id: dados.celulaId } });
  const existente = await db.pessoa.findUnique({ where: { igrejaId_telefone: { igrejaId: celula.igrejaId, telefone } } });

  const pessoaId = await db.$transaction(async (tx) => {
    const consentimento = dados.consentimento && !existente?.consentimentoEm ? { consentimentoEm: agora, consentimentoPor: usuarioId } : {};
    const pessoa = existente
      ? await tx.pessoa.update({
          where: { id: existente.id },
          data: {
            ...consentimento,
            ...(ACOMPANHAMENTO_INICIAL.includes(existente.status) ? { status: "foi_a_celula" as const } : {}),
          },
        })
      : await tx.pessoa.create({ data: { igrejaId: celula.igrejaId, nome, telefone, status: "foi_a_celula", ...consentimento } });

    // Visitante (não membro) passa a ser acompanhado por esta célula e conta como visita
    // (dashboard e boas-vindas). O líder já conhece a pessoa: o aviso ao líder fica como enviado.
    if (pessoa.status !== "membro") {
      await tx.encaminhamento.upsert({
        where: { pessoaId: pessoa.id },
        create: { pessoaId: pessoa.id, celulaId: celula.id, criadoEm: agora },
        update: { celulaId: celula.id, canceladoEm: null },
      });
      await tx.visita.create({ data: { igrejaId: celula.igrejaId, pessoaId: pessoa.id, registradaPorId: usuarioId, em: agora } });
      await tx.mensagemEnviada.upsert({
        where: { pessoaId_chave_referencia: { pessoaId: pessoa.id, chave: "aviso_lider", referencia: "" } },
        create: { pessoaId: pessoa.id, chave: "aviso_lider" },
        update: {},
      });
    }

    const encontro = await tx.encontro.upsert({
      where: { celulaId_data: { celulaId: celula.id, data: new Date(`${dados.data}T00:00:00Z`) } },
      create: { celulaId: celula.id, data: new Date(`${dados.data}T00:00:00Z`) },
      update: {},
    });
    await tx.presenca.upsert({
      where: { encontroId_pessoaId: { encontroId: encontro.id, pessoaId: pessoa.id } },
      create: { encontroId: encontro.id, pessoaId: pessoa.id, presente: true },
      update: { presente: true },
    });
    return pessoa.id;
  });
  return { ok: true, pessoaId, jaCadastrado: !!existente };
}
