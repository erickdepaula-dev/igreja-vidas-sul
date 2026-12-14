"use server";

import { APIError } from "better-auth/api";
import { redirect } from "next/navigation";
import { emailParaLogin } from "@/acesso/equipe";
import { db } from "@/lib/db";
import { obterAuth } from "@/lib/servidor";

export type EstadoEntrar = { erro: string | null; email: string };

const ERRO = "Usuário/telefone/e-mail ou senha incorretos.";

/** Entra com usuário, telefone ou e-mail (o Better Auth autentica pelo e-mail da conta). */
export async function entrar(_anterior: EstadoEntrar, form: FormData): Promise<EstadoEntrar> {
  const identificador = String(form.get("email") ?? "").trim();
  const senha = String(form.get("senha") ?? "");
  if (!identificador || !senha) return { erro: "Informe seu usuário, telefone ou e-mail e a senha.", email: identificador };
  const email = await emailParaLogin(identificador, db);
  // Mensagem única: não revela se a conta existe.
  if (!email) return { erro: ERRO, email: identificador };
  try {
    await obterAuth().api.signInEmail({ body: { email, password: senha } });
  } catch (e) {
    if (e instanceof APIError) return { erro: ERRO, email: identificador };
    throw e;
  }
  redirect("/");
}
