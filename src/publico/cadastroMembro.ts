import type { PrismaClient } from "../generated/prisma/client";
import { lerData } from "../importacao/importarMembros";
import { normalizarTelefone, type Geocodificador } from "../visitantes/cadastrarVisitante";

export type LiderParaEscolha = {
  celulaId: string;
  lider: string;
  celula: string;
  bairro: string | null;
  diaSemana: number;
  horario: string;
};

/** Opções do formulário público: nunca expõe telefone nem endereço do líder. */
export async function lideresParaEscolha(igrejaId: string, db: PrismaClient): Promise<LiderParaEscolha[]> {
  const celulas = await db.celula.findMany({ where: { igrejaId }, orderBy: { liderNome: "asc" } });
  return celulas.map((c) => ({
    celulaId: c.id, lider: c.liderNome, celula: c.nome, bairro: c.bairro, diaSemana: c.diaSemana, horario: c.horario,
  }));
}

export type FormularioMembro = {
  nome: string;
  telefone: string;
  cep: string;
  numero: string;
  /** dd/mm/aaaa, opcional. */
  nascimento: string;
  celulaId: string;
  aceite: boolean;
};

export type ResultadoFormulario =
  | { ok: true }
  | { ok: false; erro: "aceite_obrigatorio" | "telefone_invalido" | "celula_invalida" | "dados_invalidos" };

/**
 * Link enviado no grupo da igreja: a pessoa (nova ou importada sem aceite) escolhe o líder e vira membro
 * da célula dele, com o consentimento registrado como "autocadastro".
 */
export async function cadastroPublicoMembro(
  igrejaId: string,
  form: FormularioMembro,
  deps: { db: PrismaClient; geocodificar: Geocodificador },
): Promise<ResultadoFormulario> {
  if (!form.aceite) return { ok: false, erro: "aceite_obrigatorio" };
  const telefone = normalizarTelefone(form.telefone);
  if (!telefone) return { ok: false, erro: "telefone_invalido" };
  const nome = form.nome.trim();
  const nascimento = lerData(form.nascimento);
  if (!nome || nascimento === "invalida") return { ok: false, erro: "dados_invalidos" };

  const { db } = deps;
  const celula = await db.celula.findFirst({ where: { id: form.celulaId, igrejaId } });
  if (!celula) return { ok: false, erro: "celula_invalida" };

  // Página aberta: qualquer um pode digitar o telefone de outra pessoa. Quem já deu o aceite
  // ou respondeu SAIR não é alterado por aqui (nome, célula, SAIR); a resposta é a mesma,
  // para não revelar se o número existe. Mudanças nesses casos passam pelo líder ou pastor.
  const existente = await db.pessoa.findUnique({ where: { igrejaId_telefone: { igrejaId, telefone } } });
  if (existente && (existente.consentimentoEm || existente.optOutEm)) return { ok: true };

  const cep = form.cep.replace(/\D/g, "");
  const numero = form.numero.trim();
  const local = cep.length === 8 ? await deps.geocodificar(cep, numero) : null;
  const agora = new Date();

  const dados = {
    nome, status: "membro" as const, consentimentoEm: agora, consentimentoPor: "autocadastro",
    ...(cep ? { cep, numero } : {}),
    ...(nascimento ? { dataNascimento: nascimento } : {}),
    ...(local ? {
      logradouro: local.logradouro, bairro: local.bairro, cidade: local.cidade,
      latitude: local.coord.lat, longitude: local.coord.lng,
    } : {}),
  };

  await db.$transaction(async (tx) => {
    const pessoa = await tx.pessoa.upsert({
      where: { igrejaId_telefone: { igrejaId, telefone } },
      create: { igrejaId, telefone, ...dados },
      update: dados,
    });
    // Uma célula por membro: escolher outro líder move a pessoa.
    await tx.celulaMembro.deleteMany({ where: { pessoaId: pessoa.id, celulaId: { not: celula.id } } });
    await tx.celulaMembro.upsert({
      where: { celulaId_pessoaId: { celulaId: celula.id, pessoaId: pessoa.id } },
      create: { celulaId: celula.id, pessoaId: pessoa.id },
      update: {},
    });
  });
  return { ok: true };
}
