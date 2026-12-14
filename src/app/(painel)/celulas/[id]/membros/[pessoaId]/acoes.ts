"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { completarCadastro, type ConjugeInformado } from "@/celulas/completarCadastro";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";

export type Resposta = { erro: string } | null;

const MENSAGENS = {
  sem_permissao: "Você não tem permissão nesta célula.",
  nao_encontrado: "Este membro não é da sua célula.",
  nascimento_invalido: "Informe a data de nascimento (dd/mm/aaaa).",
  batismo_invalido: "Confira a data do batismo (dd/mm/aaaa) ou deixe em branco.",
  conjuge_invalido: "Escolha o cônjuge na lista ou escreva o nome.",
} as const;

export async function salvarCadastro(celulaId: string, pessoaId: string, _anterior: Resposta, form: FormData): Promise<Resposta> {
  const s = await exigirSessao();
  const t = (c: string) => String(form.get(c) ?? "").trim();
  const tipo = t("conjugeTipo");
  const conjuge: ConjugeInformado =
    tipo === "pessoa" ? { tipo, pessoaId: t("conjugeId") } : tipo === "nome" ? { tipo, nome: t("conjugeNome") } : { tipo: "nenhum" };
  const r = await completarCadastro(s.ator, celulaId, pessoaId, { nascimento: t("nascimento"), batismo: t("batismo"), conjuge }, new Date(), db);
  if (!r.ok) return { erro: MENSAGENS[r.erro] };
  revalidatePath(`/celulas/${celulaId}`);
  revalidatePath("/");
  redirect(`/celulas/${celulaId}?salvo=${pessoaId}#membros`);
}
