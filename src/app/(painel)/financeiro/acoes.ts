"use server";

import { revalidatePath } from "next/cache";
import { excluirLancamento, lancar } from "@/financeiro/lancamentos";
import type { TipoLancamento } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";

export type EstadoLancamento = { tipo: "inicial" } | { tipo: "ok"; rodada: number } | { tipo: "erro"; mensagem: string };

const MENSAGENS = {
  sem_permissao: "Você não tem permissão para lançar.",
  valor_invalido: "Valor inválido. Ex.: 150,00",
  data_invalida: "Data inválida.",
  tipo_invalido: "Escolha o tipo do lançamento.",
} as const;

export async function salvarLancamento(anterior: EstadoLancamento, form: FormData): Promise<EstadoLancamento> {
  const texto = (c: string) => String(form.get(c) ?? "").trim();
  const sessao = await exigirSessao();
  const r = await lancar(
    sessao.ator, sessao.igrejaId, sessao.usuarioId,
    { tipo: texto("tipo") as TipoLancamento, valor: texto("valor"), data: texto("data"), categoria: texto("categoria"), descricao: texto("descricao") },
    db,
  );
  if (!r.ok) return { tipo: "erro", mensagem: MENSAGENS[r.erro] };
  revalidatePath("/financeiro");
  revalidatePath("/dashboard");
  return { tipo: "ok", rodada: anterior.tipo === "ok" ? anterior.rodada + 1 : 1 };
}

export async function apagarLancamento(form: FormData) {
  const sessao = await exigirSessao();
  await excluirLancamento(sessao.ator, sessao.igrejaId, String(form.get("id") ?? ""), db);
  revalidatePath("/financeiro");
  revalidatePath("/dashboard");
}
