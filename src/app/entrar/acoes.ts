"use server";

import { APIError } from "better-auth/api";
import { redirect } from "next/navigation";
import { obterAuth } from "@/lib/servidor";

export type EstadoEntrar = { erro: string | null; email: string };

export async function entrar(_anterior: EstadoEntrar, form: FormData): Promise<EstadoEntrar> {
  const email = String(form.get("email") ?? "").trim();
  const senha = String(form.get("senha") ?? "");
  if (!email || !senha) return { erro: "Informe e-mail e senha.", email };
  try {
    await obterAuth().api.signInEmail({ body: { email, password: senha } });
  } catch (e) {
    // Mensagem única: não revela se o e-mail existe.
    if (e instanceof APIError) return { erro: "E-mail ou senha incorretos.", email };
    throw e;
  }
  redirect("/");
}
