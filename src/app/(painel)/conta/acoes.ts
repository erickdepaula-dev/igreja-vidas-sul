"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { editarIdentificadores, mensagemIdentificador } from "@/acesso/equipe";
import { SENHA_MINIMA } from "@/lib/auth";
import { db } from "@/lib/db";
import { exigirSessao, obterAuth } from "@/lib/servidor";

export type Resposta = { ok: true; mensagem: string } | { ok: false; erro: string } | null;

export async function salvarMeusDados(_anterior: Resposta, form: FormData): Promise<Resposta> {
  const s = await exigirSessao();
  const t = (c: string) => String(form.get(c) ?? "").trim();
  const dados = { nome: t("nome"), usuario: t("usuario"), email: t("email"), telefone: t("telefone") };
  const r = await editarIdentificadores(s.usuarioId, s.usuarioId, dados, db);
  if (!r.ok) {
    if (r.erro === "sem_permissao") return { ok: false, erro: "Não foi possível salvar." };
    if (r.erro === "dados_invalidos") return { ok: false, erro: "Informe o seu nome." };
    return { ok: false, erro: mensagemIdentificador(r.erro, dados) };
  }
  revalidatePath("/", "layout");
  return { ok: true, mensagem: "Dados salvos." };
}

export async function trocarMinhaSenha(_anterior: Resposta, form: FormData): Promise<Resposta> {
  await exigirSessao();
  const atual = String(form.get("atual") ?? "");
  const nova = String(form.get("nova") ?? "");
  if (nova.length < SENHA_MINIMA) return { ok: false, erro: `A senha nova precisa ter pelo menos ${SENHA_MINIMA} caracteres.` };
  if (nova !== String(form.get("confirmar") ?? "")) return { ok: false, erro: "A confirmação não bate com a senha nova." };
  try {
    // Sai dos outros aparelhos; este continua logado.
    await obterAuth().api.changePassword({ body: { currentPassword: atual, newPassword: nova, revokeOtherSessions: true }, headers: await headers() });
  } catch (e) {
    if (e instanceof APIError) return { ok: false, erro: "Senha atual incorreta." };
    throw e;
  }
  return { ok: true, mensagem: "Senha trocada. Outros aparelhos precisam entrar de novo." };
}
