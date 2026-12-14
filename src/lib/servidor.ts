import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { carregarAtor } from "../acesso/definirPapeis";
import type { Ator } from "../acesso/pode";
import { criarAuth } from "./auth";
import { db } from "./db";

function variavel(nome: string): string {
  const valor = process.env[nome];
  if (!valor) throw new Error(`Variável de ambiente ${nome} não configurada`);
  return valor;
}

let instancia: ReturnType<typeof criarAuth> | undefined;

/** Criado no primeiro uso: o build não precisa das variáveis de ambiente. */
export function obterAuth() {
  instancia ??= criarAuth(db, { secret: variavel("BETTER_AUTH_SECRET"), baseURL: variavel("BETTER_AUTH_URL") });
  return instancia;
}

export type Sessao = { usuarioId: string; nome: string; igrejaId: string; ator: Ator };

/** Sessão do usuário logado (verificada no servidor). Sem sessão → tela de login. */
export async function exigirSessao(): Promise<Sessao> {
  const cabecalhos = await headers(); // antes de tudo: torna a rota dinâmica
  const sessao = await obterAuth().api.getSession({ headers: cabecalhos });
  if (!sessao) redirect("/entrar");
  const usuario = await db.usuario.findUniqueOrThrow({ where: { id: sessao.user.id } });
  // Acesso removido pelo pastor: encerra a sessão e volta ao login.
  if (!usuario.ativo) {
    await obterAuth().api.signOut({ headers: cabecalhos }).catch(() => undefined);
    redirect("/entrar");
  }
  return {
    usuarioId: usuario.id,
    nome: usuario.nome,
    igrejaId: usuario.igrejaId,
    ator: await carregarAtor(usuario.id, db),
  };
}
