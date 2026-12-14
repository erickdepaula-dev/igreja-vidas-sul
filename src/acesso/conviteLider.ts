import { randomBytes } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { SENHA_MINIMA } from "../lib/auth";
import type { PrismaClient } from "../generated/prisma/client";
import { HORARIO } from "../celulas/horarioCelula";
import { normalizarTelefone } from "../visitantes/cadastrarVisitante";
import { DOMINIO_SEM_EMAIL, validarIdentificadores } from "./equipe";
import { pode, type Ator } from "./pode";

export const VALIDADE_CONVITE_DIAS = 7;

/** O pastor gera um link de uso único e manda só para os líderes. */
export async function gerarConviteLider(
  ator: Ator,
  igrejaId: string,
  criadoPorId: string,
  agora: Date,
  db: PrismaClient,
): Promise<{ ok: true; token: string; expiraEm: Date } | { ok: false; erro: "sem_permissao" }> {
  if (!pode(ator, "permissoes:gerenciar")) return { ok: false, erro: "sem_permissao" };
  const token = randomBytes(32).toString("base64url");
  const expiraEm = new Date(agora.getTime() + VALIDADE_CONVITE_DIAS * 86_400_000);
  await db.conviteLider.create({ data: { igrejaId, token, criadoPorId, expiraEm } });
  return { ok: true, token, expiraEm };
}

export type CadastroLider = {
  nome: string;
  /** Opcional quando houver usuário. */
  email: string;
  /** Nome de usuário para entrar (opcional). */
  usuario?: string;
  telefone: string;
  nomeCelula: string;
  diaSemana: number;
  horario: string;
  senha: string;
};

export type ResultadoConvite =
  | { ok: true; usuarioId: string; celulaId: string }
  | { ok: false; erro: "convite_invalido" | "email_em_uso" | "usuario_em_uso" | "telefone_em_uso" | "dados_invalidos" };

class ConviteIndisponivel extends Error {}

/** Cria a conta do líder (papel líder) e a célula dele. O endereço ele informa depois. */
export async function aceitarConviteLider(
  token: string,
  dados: CadastroLider,
  agora: Date,
  db: PrismaClient,
): Promise<ResultadoConvite> {
  const nome = dados.nome.trim();
  const nomeCelula = dados.nomeCelula.trim();
  const telefone = normalizarTelefone(dados.telefone);
  const valido =
    nome && nomeCelula && telefone &&
    Number.isInteger(dados.diaSemana) && dados.diaSemana >= 0 && dados.diaSemana <= 6 && HORARIO.test(dados.horario) && dados.senha.length >= SENHA_MINIMA;
  if (!valido || !telefone) return { ok: false, erro: "dados_invalidos" };

  const convite = await db.conviteLider.findUnique({ where: { token } });
  if (!convite || convite.usadoEm || convite.expiraEm <= agora) return { ok: false, erro: "convite_invalido" };
  // Usuário, e-mail e telefone únicos: avisa exatamente o que já existe.
  const ids = await validarIdentificadores({ usuario: dados.usuario, email: dados.email, telefone: dados.telefone }, db);
  if (!ids.ok) {
    const e = ids.erro;
    return { ok: false, erro: e === "email_em_uso" || e === "usuario_em_uso" || e === "telefone_em_uso" ? e : "dados_invalidos" };
  }
  const email = ids.valores.email ?? `${randomBytes(9).toString("hex")}@${DOMINIO_SEM_EMAIL}`;

  const senhaHash = await hashPassword(dados.senha);
  try {
    return await db.$transaction(async (tx) => {
      const usuario = await tx.usuario.create({
        data: {
          igrejaId: convite.igrejaId, nome, email, usuario: ids.valores.usuario, telefone,
          papeis: { create: [{ papel: "lider" }] },
        },
      });
      await tx.conta.create({
        data: { id: randomBytes(16).toString("hex"), providerId: "credential", accountId: usuario.id, userId: usuario.id, password: senhaHash },
      });
      // Marca o convite como usado de forma atômica: dois cadastros simultâneos não usam o mesmo link.
      const marcado = await tx.conviteLider.updateMany({
        where: { id: convite.id, usadoEm: null, expiraEm: { gt: agora } },
        data: { usadoEm: agora, usadoPorId: usuario.id },
      });
      if (marcado.count !== 1) throw new ConviteIndisponivel();
      const celula = await tx.celula.create({
        data: {
          igrejaId: convite.igrejaId, nome: nomeCelula, diaSemana: dados.diaSemana, horario: dados.horario,
          liderNome: nome, liderTelefone: telefone, lideres: { create: [{ usuarioId: usuario.id }] },
        },
      });
      return { ok: true as const, usuarioId: usuario.id, celulaId: celula.id };
    });
  } catch (e) {
    if (e instanceof ConviteIndisponivel) return { ok: false, erro: "convite_invalido" };
    throw e;
  }
}
