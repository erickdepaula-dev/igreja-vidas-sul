import type { PrismaClient } from "../generated/prisma/client";
import type { ChaveModelo } from "../generated/prisma/enums";
import { RODAPE_PADRAO } from "./rodape";

/** Textos iniciais; o pastor edita na aba WhatsApp. */
export const MODELOS_PADRAO: Record<ChaveModelo, string> = {
  boas_vindas:
    "Olá, {nome}! Que alegria ter você com a gente na Vidas Sul. 🙌\nO líder {lider} vai entrar em contato para te convidar para uma célula perto da sua casa.",
  aviso_lider: "Olá! Temos um novo visitante perto da sua célula: {nome}, telefone {telefone}. Que tal fazer contato hoje?",
  parabens: "Feliz aniversário, {nome}! 🎉 Que Deus abençoe sua vida com muita alegria. Com carinho, Igreja Vidas Sul.",
  rodape: RODAPE_PADRAO,
};

/** Variáveis aceitas por modelo (mostradas na tela de edição). */
export const VARIAVEIS_MODELO: Record<ChaveModelo, string[]> = {
  boas_vindas: ["{nome}", "{lider}"],
  aviso_lider: ["{nome}", "{telefone}"],
  parabens: ["{nome}"],
  rodape: [],
};

/** Cria os modelos que ainda não existem (nunca sobrescreve o que o pastor editou). */
export async function garantirModelos(igrejaId: string, db: PrismaClient): Promise<void> {
  await db.mensagemModelo.createMany({
    data: (Object.keys(MODELOS_PADRAO) as ChaveModelo[]).map((chave) => ({ igrejaId, chave, texto: MODELOS_PADRAO[chave] })),
    skipDuplicates: true,
  });
}
