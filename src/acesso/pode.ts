import type { Papel } from "../generated/prisma/enums";

export type Ator = { papeis: readonly Papel[]; celulasLideradas: readonly string[] };

export type Acao =
  | "dashboard:ver"
  | "permissoes:gerenciar"
  | "visitante:cadastrar"
  | "visitante:ver_do_dia"
  | "celula:ver"
  | "celula:marcar_presenca"
  | "celula:editar"
  | "financeiro:lancar"
  | "financeiro:ver"
  | "importacao:executar";

/** Papéis (além de pastor, que pode tudo) que liberam cada ação sem depender de recurso. */
const PAPEIS_POR_ACAO: Record<Exclude<Acao, `celula:${string}`>, readonly Papel[]> = {
  "dashboard:ver": [],
  "permissoes:gerenciar": [],
  "visitante:cadastrar": ["diacono"],
  "visitante:ver_do_dia": ["diacono"],
  "financeiro:lancar": ["financeiro_lancar"],
  "financeiro:ver": ["financeiro_ver", "financeiro_lancar"],
  "importacao:executar": [],
};

/** Regra única de acesso. Ações de célula exigem o id da célula em `recurso`. */
export function pode(ator: Ator, acao: Acao, recurso?: string): boolean {
  if (ator.papeis.includes("pastor")) return true;
  if (acao === "celula:ver" || acao === "celula:marcar_presenca" || acao === "celula:editar") {
    return recurso !== undefined && ator.papeis.includes("lider") && ator.celulasLideradas.includes(recurso);
  }
  return PAPEIS_POR_ACAO[acao].some((p) => ator.papeis.includes(p));
}
