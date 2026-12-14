import { randomBytes } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import type { PrismaClient } from "../generated/prisma/client";
import type { Papel } from "../generated/prisma/enums";
import { SENHA_MINIMA } from "../lib/auth";
import { normalizarTelefone } from "../visitantes/cadastrarVisitante";
import { carregarAtor } from "./definirPapeis";
import { pode } from "./pode";

/** Usuário: 3 a 30 letras minúsculas, números, ponto ou _. Não pode ser só número (confunde com telefone). */
export const FORMATO_USUARIO = /^(?=.*[a-z])[a-z0-9._]{3,30}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Domínio interno para contas sem e-mail (o Better Auth exige um e-mail único). Nunca recebe mensagens. */
export const DOMINIO_SEM_EMAIL = "sem-email.vidassul.invalid";

export const normalizarUsuario = (u: string) =>
  u.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export const emailInterno = (email: string) => email.endsWith(`@${DOMINIO_SEM_EMAIL}`);

/** O que a pessoa digitou no login: e-mail (tem @), telefone (só números) ou usuário. */
export function tipoDoIdentificador(entrada: string): { tipo: "email" | "telefone" | "usuario"; valor: string } | null {
  const t = entrada.trim();
  if (!t) return null;
  if (t.includes("@")) return EMAIL.test(t) ? { tipo: "email", valor: t.toLowerCase() } : null;
  if (/^[\d\s()+-]+$/.test(t)) {
    const tel = normalizarTelefone(t);
    return tel ? { tipo: "telefone", valor: tel } : null;
  }
  const u = normalizarUsuario(t);
  return FORMATO_USUARIO.test(u) ? { tipo: "usuario", valor: u } : null;
}

/** E-mail da conta (o Better Auth entra por e-mail) a partir de usuário, telefone ou e-mail. Contas inativas não entram. */
export async function emailParaLogin(entrada: string, db: PrismaClient): Promise<string | null> {
  const id = tipoDoIdentificador(entrada);
  if (!id) return null;
  const where = id.tipo === "email" ? { email: id.valor } : id.tipo === "telefone" ? { telefone: id.valor } : { usuario: id.valor };
  const u = await db.usuario.findUnique({ where, select: { email: true, ativo: true } });
  return u?.ativo ? u.email : null;
}

export type ErroIdentificador = "usuario_em_uso" | "email_em_uso" | "telefone_em_uso" | "usuario_invalido" | "email_invalido" | "telefone_invalido" | "sem_identificador";

export type Identificadores = { usuario: string | null; email: string | null; telefone: string | null };

/** Valida e confere se usuário, e-mail e telefone estão livres (ignorando a própria conta ao editar). */
export async function validarIdentificadores(
  entrada: { usuario?: string; email?: string; telefone?: string },
  db: PrismaClient,
  ignorarUsuarioId?: string,
): Promise<{ ok: true; valores: Identificadores } | { ok: false; erro: ErroIdentificador }> {
  const usuario = entrada.usuario?.trim() ? normalizarUsuario(entrada.usuario) : null;
  const email = entrada.email?.trim() ? entrada.email.trim().toLowerCase() : null;
  const telefoneBruto = entrada.telefone?.trim() || null;
  const telefone = telefoneBruto ? normalizarTelefone(telefoneBruto) : null;

  if (usuario && !FORMATO_USUARIO.test(usuario)) return { ok: false, erro: "usuario_invalido" };
  if (email && (!EMAIL.test(email) || email.endsWith(`@${DOMINIO_SEM_EMAIL}`))) return { ok: false, erro: "email_invalido" };
  if (telefoneBruto && !telefone) return { ok: false, erro: "telefone_invalido" };
  if (!usuario && !email && !telefone) return { ok: false, erro: "sem_identificador" };

  const outro = (where: object) =>
    db.usuario.findFirst({ where: { ...where, ...(ignorarUsuarioId ? { id: { not: ignorarUsuarioId } } : {}) }, select: { id: true } });
  if (usuario && (await outro({ usuario }))) return { ok: false, erro: "usuario_em_uso" };
  if (email && (await outro({ email }))) return { ok: false, erro: "email_em_uso" };
  if (telefone && (await outro({ telefone }))) return { ok: false, erro: "telefone_em_uso" };
  return { ok: true, valores: { usuario, email, telefone } };
}

/** Mensagens para a tela (o pastor vê exatamente o que já existe). */
export function mensagemIdentificador(erro: ErroIdentificador, valores: { usuario?: string; email?: string; telefone?: string }): string {
  switch (erro) {
    case "usuario_em_uso": return `O usuário "${normalizarUsuario(valores.usuario ?? "")}" já existe. Escolha outro.`;
    case "email_em_uso": return `Já existe uma conta com o e-mail ${valores.email?.trim()}.`;
    case "telefone_em_uso": return `Já existe uma conta com o telefone ${valores.telefone?.trim()}.`;
    case "usuario_invalido": return "Usuário deve ter de 3 a 30 caracteres: letras, números, ponto ou _ (sem espaços) e pelo menos uma letra.";
    case "email_invalido": return "E-mail inválido.";
    case "telefone_invalido": return "Telefone inválido. Use DDD + número.";
    case "sem_identificador": return "Informe pelo menos um jeito de entrar: usuário, e-mail ou telefone.";
  }
}

/** Usuário disponível? (para avisar enquanto o pastor digita). */
export async function usuarioDisponivel(usuario: string, db: PrismaClient): Promise<"disponivel" | "em_uso" | "invalido"> {
  const u = normalizarUsuario(usuario);
  if (!FORMATO_USUARIO.test(u)) return "invalido";
  return (await db.usuario.findUnique({ where: { usuario: u }, select: { id: true } })) ? "em_uso" : "disponivel";
}

export type NovoMembroEquipe = { nome: string; usuario?: string; email?: string; telefone?: string; senha: string; papeis: Papel[] };

export type ResultadoEquipe = { ok: true; usuarioId: string } | { ok: false; erro: ErroIdentificador | "sem_permissao" | "dados_invalidos" };

/** O pastor cria a conta de alguém da equipe (diácono, financeiro, outro pastor…). */
export async function criarMembroEquipe(atorId: string, dados: NovoMembroEquipe, db: PrismaClient): Promise<ResultadoEquipe> {
  if (!pode(await carregarAtor(atorId, db), "permissoes:gerenciar")) return { ok: false, erro: "sem_permissao" };
  const nome = dados.nome.trim();
  if (!nome || dados.senha.length < SENHA_MINIMA || dados.papeis.length === 0) return { ok: false, erro: "dados_invalidos" };

  const v = await validarIdentificadores(dados, db);
  if (!v.ok) return v;
  const ator = await db.usuario.findUniqueOrThrow({ where: { id: atorId }, select: { igrejaId: true } });
  const senhaHash = await hashPassword(dados.senha);
  const papeis = [...new Set(dados.papeis)];
  const email = v.valores.email ?? `${randomBytes(9).toString("hex")}@${DOMINIO_SEM_EMAIL}`;

  const usuario = await db.$transaction(async (tx) => {
    const u = await tx.usuario.create({
      data: {
        igrejaId: ator.igrejaId, nome, email, usuario: v.valores.usuario, telefone: v.valores.telefone,
        papeis: { create: papeis.map((papel) => ({ papel })) },
      },
    });
    await tx.conta.create({
      data: { id: randomBytes(16).toString("hex"), providerId: "credential", accountId: u.id, userId: u.id, password: senhaHash },
    });
    await tx.auditoriaPermissao.create({ data: { igrejaId: ator.igrejaId, atorId, alvoId: u.id, concedidos: papeis, removidos: [] } });
    return u;
  });
  return { ok: true, usuarioId: usuario.id };
}

/** Remove (ou devolve) o acesso. Não dá para remover a si mesmo nem o último pastor ativo. */
export async function definirAtivo(
  atorId: string,
  alvoId: string,
  ativo: boolean,
  db: PrismaClient,
): Promise<{ ok: true } | { ok: false; erro: "sem_permissao" | "proprio_acesso" | "ultimo_pastor" }> {
  if (!pode(await carregarAtor(atorId, db), "permissoes:gerenciar")) return { ok: false, erro: "sem_permissao" };
  if (atorId === alvoId) return { ok: false, erro: "proprio_acesso" };
  const alvo = await db.usuario.findUniqueOrThrow({ where: { id: alvoId }, include: { papeis: true } });
  if (!ativo && alvo.papeis.some((p) => p.papel === "pastor")) {
    const pastores = await db.usuario.count({ where: { igrejaId: alvo.igrejaId, ativo: true, papeis: { some: { papel: "pastor" } } } });
    if (pastores <= 1) return { ok: false, erro: "ultimo_pastor" };
  }
  await db.$transaction([
    db.usuario.update({ where: { id: alvoId }, data: { ativo } }),
    // Sem sessão: quem perdeu o acesso sai na hora.
    ...(ativo ? [] : [db.sessao.deleteMany({ where: { userId: alvoId } })]),
  ]);
  return { ok: true };
}

/** O pastor define uma senha provisória para alguém da equipe (ex.: esqueceu a senha). */
export async function redefinirSenha(atorId: string, alvoId: string, novaSenha: string, db: PrismaClient): Promise<"ok" | "sem_permissao" | "senha_curta"> {
  if (!pode(await carregarAtor(atorId, db), "permissoes:gerenciar")) return "sem_permissao";
  if (novaSenha.length < SENHA_MINIMA) return "senha_curta";
  const senhaHash = await hashPassword(novaSenha);
  await db.$transaction([
    db.conta.updateMany({ where: { userId: alvoId, providerId: "credential" }, data: { password: senhaHash } }),
    db.sessao.deleteMany({ where: { userId: alvoId } }),
  ]);
  return "ok";
}

/** Altera nome e formas de entrar de uma conta (com aviso de duplicado). */
export async function editarIdentificadores(
  atorId: string,
  alvoId: string,
  dados: { nome: string; usuario?: string; email?: string; telefone?: string },
  db: PrismaClient,
): Promise<{ ok: true } | { ok: false; erro: ErroIdentificador | "sem_permissao" | "dados_invalidos" }> {
  if (atorId !== alvoId && !pode(await carregarAtor(atorId, db), "permissoes:gerenciar")) return { ok: false, erro: "sem_permissao" };
  const nome = dados.nome.trim();
  if (!nome) return { ok: false, erro: "dados_invalidos" };
  const v = await validarIdentificadores(dados, db, alvoId);
  if (!v.ok) return v;
  const atual = await db.usuario.findUniqueOrThrow({ where: { id: alvoId }, select: { email: true } });
  // Sem e-mail informado: mantém o interno (ou cria um, se antes havia e-mail real).
  const email = v.valores.email ?? (emailInterno(atual.email) ? atual.email : `${randomBytes(9).toString("hex")}@${DOMINIO_SEM_EMAIL}`);
  await db.usuario.update({ where: { id: alvoId }, data: { nome, email, usuario: v.valores.usuario, telefone: v.valores.telefone } });
  return { ok: true };
}
