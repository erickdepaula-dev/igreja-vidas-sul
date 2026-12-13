import type { PrismaClient } from "../generated/prisma/client";

/** Mensagem recebida já normalizada pelo adaptador do webhook da Evolution. */
export type MensagemRecebida = { de: string; texto: string };
export type ResultadoRecebimento = { acao: "opt_out" } | { acao: "nenhuma" };

function ehPedidoDeSaida(texto: string): boolean {
  const limpo = texto.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z]/gi, "").toLowerCase();
  return limpo === "sair";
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
  if (!ehPedidoDeSaida(msg.texto)) return { acao: "nenhuma" };

  const { db } = deps;
  const pessoas = await db.pessoa.findMany({ where: { telefone: telefoneLocal(msg.de) }, select: { id: true } });
  if (pessoas.length === 0) return { acao: "nenhuma" };

  const ids = pessoas.map((p) => p.id);
  const agora = new Date();
  await db.$transaction([
    db.pessoa.updateMany({ where: { id: { in: ids }, optOutEm: null }, data: { optOutEm: agora } }),
    db.encaminhamento.updateMany({ where: { pessoaId: { in: ids }, canceladoEm: null }, data: { canceladoEm: agora } }),
  ]);
  return { acao: "opt_out" };
}
