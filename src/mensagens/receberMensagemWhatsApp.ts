import type { PrismaClient } from "../generated/prisma/client";

/** Mensagem recebida já normalizada pelo adaptador do webhook da Evolution. */
export type MensagemRecebida = { de: string; texto: string };
export type ResultadoRecebimento = { acao: "opt_out" } | { acao: "voltou" } | { acao: "nenhuma" };

/** "  Sair. " → "sair": sem acento, pontuação ou espaço. */
function comando(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z]/gi, "").toLowerCase();
}

/** 5511987654321 → 11987654321 (como gravado em Pessoa.telefone). */
function telefoneLocal(de: string): string {
  const d = de.replace(/\D/g, "");
  return d.length >= 12 && d.startsWith("55") ? d.slice(2) : d;
}

export async function receberMensagemWhatsApp(
  msg: MensagemRecebida,
  deps: { db: PrismaClient },
): Promise<ResultadoRecebimento> {
  const pedido = comando(msg.texto);
  if (pedido !== "sair" && pedido !== "voltar") return { acao: "nenhuma" };

  const { db } = deps;
  const pessoas = await db.pessoa.findMany({ where: { telefone: telefoneLocal(msg.de) }, select: { id: true } });
  if (pessoas.length === 0) return { acao: "nenhuma" };

  // VOLTAR: a própria pessoa, pelo próprio número, pede para receber de novo (LGPD).
  // O encaminhamento cancelado não volta: o líder retoma o contato se fizer sentido.
  if (pedido === "voltar") {
    const r = await db.pessoa.updateMany({
      where: { id: { in: pessoas.map((p) => p.id) }, optOutEm: { not: null } },
      data: { optOutEm: null, optOutVistoEm: null },
    });
    return r.count > 0 ? { acao: "voltou" } : { acao: "nenhuma" };
  }

  const ids = pessoas.map((p) => p.id);
  const agora = new Date();
  await db.$transaction([
    db.pessoa.updateMany({ where: { id: { in: ids }, optOutEm: null }, data: { optOutEm: agora } }),
    db.encaminhamento.updateMany({ where: { pessoaId: { in: ids }, canceladoEm: null }, data: { canceladoEm: agora } }),
  ]);
  return { acao: "opt_out" };
}
