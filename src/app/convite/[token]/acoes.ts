"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { aceitarConviteLider } from "@/acesso/conviteLider";
import { db } from "@/lib/db";
import { obterAuth } from "@/lib/servidor";

export type ValoresLider = { nome: string; email: string; telefone: string; nomeCelula: string; diaSemana: string; horario: string };
export type EstadoCadastroLider = { tipo: "inicial" } | { tipo: "erro"; mensagem: string; valores: ValoresLider };

const MENSAGENS = {
  convite_invalido: "Este link de convite já foi usado ou expirou. Peça um novo ao pastor.",
  email_em_uso: "Já existe uma conta com este e-mail. Entre pela tela de login.",
  dados_invalidos: "Confira os dados: telefone com DDD, e-mail válido, horário (ex.: 20:00) e senha com pelo menos 8 caracteres.",
} as const;

export async function cadastrarLider(token: string, _anterior: EstadoCadastroLider, form: FormData): Promise<EstadoCadastroLider> {
  const t = (c: string) => String(form.get(c) ?? "").trim();
  const valores: ValoresLider = { nome: t("nome"), email: t("email"), telefone: t("telefone"), nomeCelula: t("nomeCelula"), diaSemana: t("diaSemana"), horario: t("horario") };
  const senha = String(form.get("senha") ?? "");

  const r = await aceitarConviteLider(token, { ...valores, diaSemana: Number(valores.diaSemana), senha }, new Date(), db);
  if (!r.ok) return { tipo: "erro", mensagem: MENSAGENS[r.erro], valores };

  // Conta criada: já entra logado.
  await obterAuth().api.signInEmail({ body: { email: valores.email.toLowerCase(), password: senha }, headers: await headers() });
  redirect("/");
}
