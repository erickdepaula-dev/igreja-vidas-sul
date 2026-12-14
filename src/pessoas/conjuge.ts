import type { Prisma } from "../generated/prisma/client";

/** Cônjuge: ninguém, alguém cadastrado (vínculo nos dois cadastros) ou só o nome. */
export type ConjugeInformado = { tipo: "nenhum" } | { tipo: "pessoa"; pessoaId: string } | { tipo: "nome"; nome: string };

/** Converte o informado em campos; `null` se inválido (nome vazio ou a própria pessoa). */
export function camposConjuge(pessoaId: string, c: ConjugeInformado): { conjugeId: string | null; conjugeNome: string | null } | null {
  if (c.tipo === "pessoa") return c.pessoaId && c.pessoaId !== pessoaId ? { conjugeId: c.pessoaId, conjugeNome: null } : null;
  if (c.tipo === "nome") return c.nome.trim() ? { conjugeId: null, conjugeNome: c.nome.trim() } : null;
  return { conjugeId: null, conjugeNome: null };
}

/** Grava o cônjuge mantendo o vínculo recíproco: desfaz o antigo e liga o novo, se ele ainda não tiver outro. */
export async function gravarConjuge(
  tx: Prisma.TransactionClient,
  pessoaId: string,
  anterior: string | null,
  campos: { conjugeId: string | null; conjugeNome: string | null },
) {
  if (anterior && anterior !== campos.conjugeId) {
    await tx.pessoa.updateMany({ where: { id: anterior, conjugeId: pessoaId }, data: { conjugeId: null } });
  }
  await tx.pessoa.update({ where: { id: pessoaId }, data: campos });
  if (campos.conjugeId) {
    await tx.pessoa.updateMany({ where: { id: campos.conjugeId, conjugeId: null }, data: { conjugeId: pessoaId, conjugeNome: null } });
  }
}

/** Lê o cônjuge enviado pelo formulário (campos conjugeTipo, conjugeId, conjugeNome). */
export function lerConjuge(form: FormData): ConjugeInformado {
  const t = (c: string) => String(form.get(c) ?? "").trim();
  const tipo = t("conjugeTipo");
  if (tipo === "pessoa") return { tipo, pessoaId: t("conjugeId") };
  if (tipo === "nome") return { tipo, nome: t("conjugeNome") };
  return { tipo: "nenhum" };
}

/** Batizado: "sim", "nao" ou "" (não informado). A data é opcional e só vale para quem é batizado. */
export function lerBatismo(batizado: string, data: string, agora: Date): { batizado: boolean | null; batismoEm: Date | null } | null {
  if (batizado !== "sim") return batizado === "nao" ? { batizado: false, batismoEm: null } : batizado === "" ? { batizado: null, batismoEm: null } : null;
  const d = data.trim();
  if (!d) return { batizado: true, batismoEm: null };
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(d);
  if (!m) return null;
  const [dia, mes, ano] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const em = new Date(Date.UTC(ano, mes - 1, dia));
  return em.getUTCDate() === dia && em.getUTCMonth() === mes - 1 && em <= agora ? { batizado: true, batismoEm: em } : null;
}
