import type { PrismaClient } from "../generated/prisma/client";

export const RODAPE_PADRAO =
  "Fique tranquilo: só enviamos mensagens importantes da igreja. Se preferir não receber, responda SAIR.";

/** Rodapé editável pelo pastor (MensagemModelo "rodape"); sem configuração, usa o padrão. */
export async function comRodape(texto: string, igrejaId: string, db: PrismaClient): Promise<string> {
  const modelo = await db.mensagemModelo.findUnique({ where: { igrejaId_chave: { igrejaId, chave: "rodape" } } });
  return `${texto}\n\n${modelo?.texto ?? RODAPE_PADRAO}`;
}
