"use server";

import { revalidatePath } from "next/cache";
import {
  criarMembroEquipe, definirAtivo, editarIdentificadores, mensagemIdentificador, redefinirSenha, usuarioDisponivel,
} from "@/acesso/equipe";
import { definirCelulasDoLider } from "@/acesso/celulasDoLider";
import { definirPapeis } from "@/acesso/definirPapeis";
import type { Papel } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";

export type Resposta = { ok: true; mensagem: string; rodada: number } | { ok: false; erro: string } | null;

const PAPEIS: Papel[] = ["pastor", "diacono", "lider", "financeiro_lancar", "financeiro_ver"];
const texto = (f: FormData, c: string) => String(f.get(c) ?? "").trim();
const papeisDo = (f: FormData) => f.getAll("papel").map(String).filter((p): p is Papel => (PAPEIS as string[]).includes(p));
const ok = (anterior: Resposta, mensagem: string): Resposta => ({ ok: true, mensagem, rodada: (anterior?.ok ? anterior.rodada : 0) + 1 });

/** Aviso enquanto o pastor digita o usuário. */
export async function conferirUsuario(usuario: string): Promise<"disponivel" | "em_uso" | "invalido"> {
  await exigirSessao();
  return usuarioDisponivel(usuario, db);
}

export async function novoMembro(anterior: Resposta, form: FormData): Promise<Resposta> {
  const s = await exigirSessao();
  const dados = { nome: texto(form, "nome"), usuario: texto(form, "usuario"), email: texto(form, "email"), telefone: texto(form, "telefone") };
  const r = await criarMembroEquipe(s.usuarioId, { ...dados, senha: String(form.get("senha") ?? ""), papeis: papeisDo(form) }, db);
  if (!r.ok) {
    if (r.erro === "sem_permissao") return { ok: false, erro: "Só o pastor cria contas." };
    if (r.erro === "dados_invalidos") return { ok: false, erro: "Informe o nome, uma senha de pelo menos 8 caracteres e pelo menos um papel." };
    return { ok: false, erro: mensagemIdentificador(r.erro, dados) };
  }
  revalidatePath("/equipe");
  return ok(anterior, `Conta de ${dados.nome} criada. Passe o usuário (ou telefone/e-mail) e a senha para a pessoa.`);
}

export async function salvarMembro(alvoId: string, anterior: Resposta, form: FormData): Promise<Resposta> {
  const s = await exigirSessao();
  const dados = { nome: texto(form, "nome"), usuario: texto(form, "usuario"), email: texto(form, "email"), telefone: texto(form, "telefone") };
  const id = await editarIdentificadores(s.usuarioId, alvoId, dados, db);
  if (!id.ok) {
    if (id.erro === "sem_permissao") return { ok: false, erro: "Só o pastor altera contas." };
    if (id.erro === "dados_invalidos") return { ok: false, erro: "Informe o nome." };
    return { ok: false, erro: mensagemIdentificador(id.erro, dados) };
  }
  const p = await definirPapeis(s.usuarioId, alvoId, papeisDo(form), db);
  if (!p.ok) return { ok: false, erro: p.erro === "ultimo_pastor" ? "A igreja precisa ter pelo menos um pastor." : "Só o pastor altera papéis." };
  revalidatePath("/equipe");
  return ok(anterior, "Alterações salvas.");
}

export async function novaSenha(alvoId: string, anterior: Resposta, form: FormData): Promise<Resposta> {
  const s = await exigirSessao();
  const r = await redefinirSenha(s.usuarioId, alvoId, String(form.get("senha") ?? ""), db);
  if (r === "senha_curta") return { ok: false, erro: "A senha precisa ter pelo menos 8 caracteres." };
  if (r === "sem_permissao") return { ok: false, erro: "Só o pastor redefine senhas." };
  return ok(anterior, "Senha trocada. A pessoa precisa entrar de novo com a senha nova.");
}

export async function alternarAcesso(alvoId: string, ativo: boolean): Promise<Resposta> {
  const s = await exigirSessao();
  const r = await definirAtivo(s.usuarioId, alvoId, ativo, db);
  if (!r.ok) {
    const msg = { sem_permissao: "Só o pastor remove acessos.", proprio_acesso: "Você não pode remover o seu próprio acesso.", ultimo_pastor: "Não dá para remover o último pastor." };
    return { ok: false, erro: msg[r.erro] };
  }
  revalidatePath("/equipe");
  return { ok: true, mensagem: ativo ? "Acesso devolvido." : "Acesso removido.", rodada: 1 };
}

export async function salvarCelulasDoLider(alvoId: string, anterior: Resposta, form: FormData): Promise<Resposta> {
  const s = await exigirSessao();
  const r = await definirCelulasDoLider(s.usuarioId, alvoId, form.getAll("celula").map(String), db);
  if (!r.ok) {
    const erro = { sem_permissao: "Só o pastor liga líderes a células.", nao_e_lider: "Marque o papel Líder e salve antes de escolher as células.", celula_invalida: "Célula não encontrada." };
    return { ok: false, erro: erro[r.erro] };
  }
  revalidatePath("/", "layout");
  return ok(anterior, "Células do líder salvas.");
}
