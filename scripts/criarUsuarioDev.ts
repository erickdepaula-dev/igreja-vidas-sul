/**
 * Só para desenvolvimento local: cria a igreja e um usuário pastor+diácono
 * com DEV_EMAIL / DEV_SENHA do .env.local. Recusa rodar fora do localhost.
 *   npx tsx --env-file=.env.local scripts/criarUsuarioDev.ts
 */
import { randomBytes } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { db } from "../src/lib/db";

async function main() {
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (url.hostname !== "localhost") throw new Error("Este script só roda contra banco local.");
  const email = process.env.DEV_EMAIL;
  const senha = process.env.DEV_SENHA;
  if (!email || !senha) throw new Error("Defina DEV_EMAIL e DEV_SENHA no .env.local");

  if (await db.usuario.findUnique({ where: { email } })) {
    console.log("Usuário de desenvolvimento já existe.");
    return;
  }
  const igreja = (await db.igreja.findFirst()) ?? (await db.igreja.create({ data: { nome: "Igreja Vidas Sul (dev)" } }));
  const usuario = await db.usuario.create({
    data: {
      igrejaId: igreja.id, nome: "Pastor (dev)", email,
      papeis: { create: [{ papel: "pastor" }, { papel: "diacono" }] },
    },
  });
  await db.conta.create({
    data: { id: randomBytes(16).toString("hex"), providerId: "credential", accountId: usuario.id, userId: usuario.id, password: await hashPassword(senha) },
  });
  console.log("Usuário de desenvolvimento criado.");
}

main().finally(() => db.$disconnect());
