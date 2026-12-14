import type { PrismaClient } from "../generated/prisma/client";
import type { TipoLancamento } from "../generated/prisma/enums";
import { pode, type Ator } from "../acesso/pode";

/** "1.234,56" / "1234.5" / "R$ 50" → centavos (inteiro). Inválido ou ≤ 0 → null. */
export function lerValorEmCentavos(texto: string): number | null {
  let s = texto.replace(/[R$\s]/g, "");
  if (!/^\d[\d.,]*$/.test(s)) return null;
  const ultimaVirgula = s.lastIndexOf(",");
  const ultimoPonto = s.lastIndexOf(".");
  const sep = Math.max(ultimaVirgula, ultimoPonto);
  // Separador decimal: o último, se tiver 1 ou 2 dígitos depois; o resto é milhar.
  if (sep >= 0 && s.length - sep - 1 <= 2) {
    s = `${s.slice(0, sep).replace(/[.,]/g, "")}.${s.slice(sep + 1)}`;
  } else {
    s = s.replace(/[.,]/g, "");
  }
  const centavos = Math.round(Number(s) * 100);
  return Number.isSafeInteger(centavos) && centavos > 0 ? centavos : null;
}

export type NovoLancamento = { tipo: TipoLancamento; valor: string; data: string; categoria: string; descricao: string };

export type ResultadoLancamento =
  | { ok: true }
  | { ok: false; erro: "sem_permissao" | "valor_invalido" | "data_invalida" | "tipo_invalido" };

const TIPOS: readonly string[] = ["dizimo", "oferta", "despesa"];

export async function lancar(
  ator: Ator,
  igrejaId: string,
  criadoPorId: string,
  novo: NovoLancamento,
  db: PrismaClient,
): Promise<ResultadoLancamento> {
  if (!pode(ator, "financeiro:lancar")) return { ok: false, erro: "sem_permissao" };
  if (!TIPOS.includes(novo.tipo)) return { ok: false, erro: "tipo_invalido" };
  const valorCentavos = lerValorEmCentavos(novo.valor);
  if (valorCentavos === null) return { ok: false, erro: "valor_invalido" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(novo.data) || Number.isNaN(Date.parse(`${novo.data}T00:00:00Z`))) {
    return { ok: false, erro: "data_invalida" };
  }
  await db.lancamentoFinanceiro.create({
    data: {
      igrejaId, tipo: novo.tipo, valorCentavos, data: new Date(`${novo.data}T00:00:00Z`),
      categoria: novo.categoria.trim() || null, descricao: novo.descricao.trim() || null, criadoPorId,
    },
  });
  return { ok: true };
}

/** Lançamentos de "YYYY-MM", mais recentes primeiro. */
export async function lancamentosDoMes(ator: Ator, igrejaId: string, mes: string, db: PrismaClient) {
  if (!pode(ator, "financeiro:ver")) return null;
  const [ano, num] = [Number(mes.slice(0, 4)), Number(mes.slice(5, 7))];
  return db.lancamentoFinanceiro.findMany({
    where: { igrejaId, data: { gte: new Date(Date.UTC(ano, num - 1, 1)), lt: new Date(Date.UTC(ano, num, 1)) } },
    orderBy: [{ data: "desc" }, { criadoEm: "desc" }],
  });
}

/** Excluir corrige um lançamento errado (quem lança pode excluir). */
export async function excluirLancamento(ator: Ator, igrejaId: string, id: string, db: PrismaClient): Promise<boolean> {
  if (!pode(ator, "financeiro:lancar")) return false;
  const r = await db.lancamentoFinanceiro.deleteMany({ where: { id, igrejaId } });
  return r.count === 1;
}
