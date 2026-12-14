import type { PrismaClient } from "../generated/prisma/client";
import type { Ator } from "../acesso/pode";
import { HORARIO } from "./horarioCelula";

export type NovaCelula = { nome: string; diaSemana: number; horario: string };

export type ResultadoNovaCelula = { ok: true; celulaId: string } | { ok: false; erro: "sem_permissao" | "ja_tem_celula" | "dados_invalidos" };

/**
 * Líder criado pela tela Equipe (sem convite) ainda não tem célula: ele mesmo cria a dele,
 * como no convite. O endereço ele informa depois, na página da célula.
 */
export async function criarCelulaDoLider(ator: Ator, usuarioId: string, dados: NovaCelula, db: PrismaClient): Promise<ResultadoNovaCelula> {
  if (!ator.papeis.includes("lider")) return { ok: false, erro: "sem_permissao" };
  if (ator.celulasLideradas.length > 0) return { ok: false, erro: "ja_tem_celula" };
  const nome = dados.nome.trim();
  if (!nome || !Number.isInteger(dados.diaSemana) || dados.diaSemana < 0 || dados.diaSemana > 6 || !HORARIO.test(dados.horario)) {
    return { ok: false, erro: "dados_invalidos" };
  }
  const usuario = await db.usuario.findUniqueOrThrow({ where: { id: usuarioId } });
  const celula = await db.celula.create({
    data: {
      igrejaId: usuario.igrejaId, nome, diaSemana: dados.diaSemana, horario: dados.horario,
      liderNome: usuario.nome, liderTelefone: usuario.telefone ?? "",
      lideres: { create: [{ usuarioId }] },
    },
  });
  return { ok: true, celulaId: celula.id };
}
