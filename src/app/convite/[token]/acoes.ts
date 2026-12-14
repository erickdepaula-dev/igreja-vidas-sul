"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { aceitarConviteLider } from "@/acesso/conviteLider";
import { emailParaLogin, mensagemIdentificador } from "@/acesso/equipe";
import { db } from "@/lib/db";
import { obterAuth } from "@/lib/servidor";

export type ValoresLider = { nome: string; usuario: string; email: string; telefone: string; nomeCelula: string; diaSemana: string; horario: string };
export type EstadoCadastroLider = { tipo: "inicial" } | { tipo: "erro"; mensagem: string; valores: ValoresLider };

const MENSAGENS = {
  convite_invalido: "Este link de convite já foi usado ou expirou. Peça um novo ao pastor.",
  dados_invalidos: "Confira os dados: telefone com DDD, usuário (3 a 30 letras ou números, sem espaço) ou e-mail válido, horário (ex.: 20:00) e senha com pelo menos 8 caracteres.",
} as const;

export async function cadastrarLider(token: string, _anterior: EstadoCadastroLider, form: FormData): Promise<EstadoCadastroLider> {
  const t = (c: string) => String(form.get(c) ?? "").trim();
  const valores: ValoresLider = { nome: t("nome"), usuario: t("usuario"), email: t("email"), telefone: t("telefone"), nomeCelula: t("nomeCelula"), diaSemana: t("diaSemana"), horario: t("horario") };
  const senha = String(form.get("senha") ?? "");

  const r = await aceitarConviteLider(token, { ...valores, diaSemana: Number(valores.diaSemana), senha }, new Date(), db);
  if (!r.ok) {
    const mensagem = r.erro === "convite_invalido" || r.erro === "dados_invalidos" ? MENSAGENS[r.erro] : mensagemIdentificador(r.erro, valores);
    return { tipo: "erro", mensagem, valores };
  }

  // Conta criada: já entra logado.
  const email = await emailParaLogin(valores.telefone, db);
  if (email) await obterAuth().api.signInEmail({ body: { email, password: senha }, headers: await headers() });
  redirect("/");
}
