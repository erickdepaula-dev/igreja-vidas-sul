import type { PrismaClient } from "../generated/prisma/client";
import { pode, type Ator } from "../acesso/pode";
import { normalizarTelefone } from "../visitantes/cadastrarVisitante";
import { lerCsv, normalizarTexto } from "./csv";

/**
 * Importação única dos membros atuais. Colunas: Nome, Telefone (obrigatórias),
 * Célula, Nascimento, Membro desde (datas dd/mm/aaaa). Células são buscadas pelo
 * nome entre as já cadastradas. Consentimento fica nulo até o líder registrar.
 */
export type LinhaPrevia = { linha: number; nome: string; acao: "criar" | "atualizar"; celula: string | null };
export type ErroLinha = { linha: number; erro: string };
export type Previa = { ok: true; linhas: LinhaPrevia[]; erros: ErroLinha[] } | { ok: false; erro: string };

type LinhaValida = LinhaPrevia & {
  telefone: string;
  celulaId: string | null;
  nascimento: Date | null;
  membroDesde: Date | null;
  pessoaId: string | null;
};

export function lerData(valor: string): Date | null | "invalida" {
  const v = valor.trim();
  if (!v) return null;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v);
  if (!m) return "invalida";
  const [d, mes, ano] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const data = new Date(Date.UTC(ano, mes - 1, d));
  return data.getUTCDate() === d && data.getUTCMonth() === mes - 1 ? data : "invalida";
}

async function analisar(
  ator: Ator,
  igrejaId: string,
  csv: string,
  db: PrismaClient,
): Promise<{ ok: true; validas: LinhaValida[]; erros: ErroLinha[] } | { ok: false; erro: string }> {
  if (!pode(ator, "importacao:executar")) return { ok: false, erro: "Sem permissão" };

  const [cabecalho = [], ...corpo] = lerCsv(csv);
  const col = (nome: string) => cabecalho.findIndex((c) => normalizarTexto(c) === nome);
  const iNome = col("nome");
  const iTel = col("telefone");
  if (iNome < 0 || iTel < 0) return { ok: false, erro: "Colunas obrigatórias: Nome, Telefone" };
  const [iCel, iNasc, iDesde] = [col("celula"), col("nascimento"), col("membro desde")];

  const celulas = await db.celula.findMany({ where: { igrejaId }, select: { id: true, nome: true } });
  const celulaPorNome = new Map(celulas.map((c) => [normalizarTexto(c.nome), c]));
  const existentes = new Map(
    (await db.pessoa.findMany({ where: { igrejaId }, select: { id: true, telefone: true } })).map((p) => [p.telefone, p.id]),
  );

  const validas: LinhaValida[] = [];
  const erros: ErroLinha[] = [];
  const vistos = new Map<string, number>();

  corpo.forEach((campos, i) => {
    const linha = i + 2;
    const valor = (idx: number) => (idx >= 0 ? (campos[idx] ?? "").trim() : "");
    if (campos.every((c) => c.trim() === "")) return;

    const nome = valor(iNome);
    if (!nome) return void erros.push({ linha, erro: "Nome vazio" });
    const telefone = normalizarTelefone(valor(iTel));
    if (!telefone) return void erros.push({ linha, erro: "Telefone inválido" });
    const repetida = vistos.get(telefone);
    if (repetida) return void erros.push({ linha, erro: `Telefone repetido na planilha (linha ${repetida})` });
    vistos.set(telefone, linha);

    const nomeCelula = valor(iCel);
    const celula = nomeCelula ? celulaPorNome.get(normalizarTexto(nomeCelula)) : undefined;
    if (nomeCelula && !celula) return void erros.push({ linha, erro: `Célula "${nomeCelula}" não encontrada` });
    const nascimento = lerData(valor(iNasc));
    if (nascimento === "invalida") return void erros.push({ linha, erro: "Data de nascimento inválida" });
    const membroDesde = lerData(valor(iDesde));
    if (membroDesde === "invalida") return void erros.push({ linha, erro: "Data de \"membro desde\" inválida" });

    const pessoaId = existentes.get(telefone) ?? null;
    validas.push({
      linha, nome, acao: pessoaId ? "atualizar" : "criar", celula: celula?.nome ?? null,
      telefone, celulaId: celula?.id ?? null, nascimento, membroDesde, pessoaId,
    });
  });

  return { ok: true, validas, erros };
}

export async function previsualizarImportacao(ator: Ator, igrejaId: string, csv: string, db: PrismaClient): Promise<Previa> {
  const r = await analisar(ator, igrejaId, csv, db);
  if (!r.ok) return r;
  return {
    ok: true,
    linhas: r.validas.map(({ linha, nome, acao, celula }) => ({ linha, nome, acao, celula })),
    erros: r.erros,
  };
}

/** Grava tudo numa transação, só se a planilha não tiver nenhum erro. */
export async function confirmarImportacao(
  ator: Ator,
  igrejaId: string,
  csv: string,
  db: PrismaClient,
): Promise<{ ok: true; criados: number; atualizados: number } | { ok: false; erro: string }> {
  const r = await analisar(ator, igrejaId, csv, db);
  if (!r.ok) return r;
  if (r.erros.length > 0) return { ok: false, erro: `A planilha tem ${r.erros.length} erro(s); corrija e confira de novo` };

  await db.$transaction(async (tx) => {
    for (const l of r.validas) {
      const dados = {
        status: "membro" as const,
        ...(l.membroDesde ? { membroDesde: l.membroDesde } : {}),
        ...(l.nascimento ? { dataNascimento: l.nascimento } : {}),
      };
      const pessoa = l.pessoaId
        ? await tx.pessoa.update({ where: { id: l.pessoaId }, data: dados })
        : await tx.pessoa.create({ data: { igrejaId, nome: l.nome, telefone: l.telefone, ...dados } });
      if (l.celulaId) {
        await tx.celulaMembro.upsert({
          where: { celulaId_pessoaId: { celulaId: l.celulaId, pessoaId: pessoa.id } },
          create: { celulaId: l.celulaId, pessoaId: pessoa.id },
          update: {},
        });
      }
    }
  });

  const atualizados = r.validas.filter((l) => l.acao === "atualizar").length;
  return { ok: true, criados: r.validas.length - atualizados, atualizados };
}
