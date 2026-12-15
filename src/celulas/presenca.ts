import type { PrismaClient } from "../generated/prisma/client";
import { pode, type Ator } from "../acesso/pode";
import { diaValido } from "../dominio/dia";

export type MarcacaoPresenca = {
  celulaId: string;
  /** Dia do encontro, "YYYY-MM-DD". */
  data: string;
  /** Pessoas presentes: membros da célula e, se houver, visitantes. */
  presentes: readonly string[];
};

export type ResultadoPresenca =
  | { ok: true; presentes: number; faltas: number }
  | { ok: false; erro: "sem_permissao" | "data_invalida" };

const paraData = (dia: string) => new Date(`${dia}T00:00:00Z`);
const paraDia = (d: Date) => d.toISOString().slice(0, 10);

/** Registra (ou substitui) a presença de um encontro. Membro não marcado = falta. */
export async function registrarPresenca(
  ator: Ator,
  marcacao: MarcacaoPresenca,
  db: PrismaClient,
): Promise<ResultadoPresenca> {
  if (!pode(ator, "celula:marcar_presenca", marcacao.celulaId)) return { ok: false, erro: "sem_permissao" };
  if (!diaValido(marcacao.data)) return { ok: false, erro: "data_invalida" };

  const membros = (await db.celulaMembro.findMany({ where: { celulaId: marcacao.celulaId } })).map((m) => m.pessoaId);
  const presentes = new Set(marcacao.presentes);
  const pessoas = new Set([...membros, ...presentes]);
  const linhas = [...pessoas].map((pessoaId) => ({ pessoaId, presente: presentes.has(pessoaId) }));

  await db.$transaction(async (tx) => {
    const encontro = await tx.encontro.upsert({
      where: { celulaId_data: { celulaId: marcacao.celulaId, data: paraData(marcacao.data) } },
      create: { celulaId: marcacao.celulaId, data: paraData(marcacao.data) },
      update: {},
    });
    await tx.presenca.deleteMany({ where: { encontroId: encontro.id } });
    await tx.presenca.createMany({ data: linhas.map((l) => ({ ...l, encontroId: encontro.id })) });
  });

  return { ok: true, presentes: presentes.size, faltas: linhas.filter((l) => !l.presente).length };
}

export type AlertaFalta = { pessoaId: string; nome: string; celula: string; ultimaPresenca: string | null };

/** Membros que faltaram aos 2 últimos encontros da célula. Sem `celulaId`: todas as células. */
export async function alertasDeFalta(filtro: { celulaId?: string }, db: PrismaClient): Promise<AlertaFalta[]> {
  const celulas = await db.celula.findMany({
    where: filtro.celulaId ? { id: filtro.celulaId } : {},
    include: {
      membros: { include: { pessoa: true } },
      encontros: { orderBy: { data: "desc" }, include: { presencas: true } },
    },
  });

  const alertas: AlertaFalta[] = [];
  for (const celula of celulas) {
    const [ultimo, penultimo] = celula.encontros;
    if (!ultimo || !penultimo) continue;
    const faltou = (enc: typeof ultimo, pessoaId: string) =>
      enc.presencas.some((p) => p.pessoaId === pessoaId && !p.presente);

    for (const { pessoa } of celula.membros) {
      if (!faltou(ultimo, pessoa.id) || !faltou(penultimo, pessoa.id)) continue;
      const presente = celula.encontros.find((e) => e.presencas.some((p) => p.pessoaId === pessoa.id && p.presente));
      alertas.push({
        pessoaId: pessoa.id, nome: pessoa.nome, celula: celula.nome,
        ultimaPresenca: presente ? paraDia(presente.data) : null,
      });
    }
  }
  return alertas;
}
