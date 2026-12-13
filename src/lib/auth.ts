import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import type { PrismaClient } from "../generated/prisma/client";

export const SENHA_MINIMA = 8;

/**
 * Login por e-mail e senha. Cadastro público desligado: contas nascem pelo
 * convite de líder ou pelo pastor. O "user" do Better Auth é o nosso Usuario.
 */
export function criarAuth(db: PrismaClient, opcoes: { secret: string; baseURL: string }) {
  return betterAuth({
    secret: opcoes.secret,
    baseURL: opcoes.baseURL,
    database: prismaAdapter(db, { provider: "postgresql" }),
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: SENHA_MINIMA },
    user: {
      modelName: "usuario",
      fields: { name: "nome" },
      additionalFields: { igrejaId: { type: "string", required: true, input: false } },
    },
    session: { modelName: "sessao" },
    account: { modelName: "conta" },
    verification: { modelName: "verificacao" },
    plugins: [nextCookies()],
  });
}
