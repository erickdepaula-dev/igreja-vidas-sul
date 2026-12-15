"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { emailParaLogin } from "@/acesso/equipe";
import { criarProtecaoLogin, ipDaRequisicao } from "@/acesso/protecaoLogin";
import { db } from "@/lib/db";
import { obterAuth } from "@/lib/servidor";

export type EstadoEntrar = { erro: string | null; email: string };

const ERRO = "Usuário/telefone/e-mail ou senha incorretos.";
const BLOQUEADO = "Muitas tentativas erradas. Espere 15 minutos e tente de novo.";

/**
 * O login chama o Better Auth pelo servidor, e o limite de tentativas dele só vale
 * para chamadas que passam por /api/auth. Este freio cobre a tela de login.
 */
const protecao = criarProtecaoLogin({ falhasPorConta: 5, falhasPorIp: 20, janelaMs: 15 * 60_000 });

/** Entra com usuário, telefone ou e-mail (o Better Auth autentica pelo e-mail da conta). */
export async function entrar(_anterior: EstadoEntrar, form: FormData): Promise<EstadoEntrar> {
  const identificador = String(form.get("email") ?? "").trim();
  const senha = String(form.get("senha") ?? "");
  if (!identificador || !senha) return { erro: "Informe seu usuário, telefone ou e-mail e a senha.", email: identificador };

  const ip = ipDaRequisicao(await headers());
  if (!protecao.podeTentar(ip, identificador)) return { erro: BLOQUEADO, email: identificador };

  const email = await emailParaLogin(identificador, db);
  try {
    // Mensagem única: não revela se a conta existe.
    if (!email) throw new APIError("UNAUTHORIZED");
    await obterAuth().api.signInEmail({ body: { email, password: senha } });
  } catch (e) {
    if (!(e instanceof APIError)) throw e;
    protecao.registrarFalha(ip, identificador);
    return { erro: ERRO, email: identificador };
  }
  protecao.registrarSucesso(identificador);
  redirect("/");
}
