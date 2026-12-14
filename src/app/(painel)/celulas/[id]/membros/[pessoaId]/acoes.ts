"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { completarCadastro } from "@/celulas/completarCadastro";
import { lerConjuge } from "@/pessoas/conjuge";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";

export type Resposta = { erro: string } | null;

const MENSAGENS = {
  sem_permissao: "Você não tem permissão nesta célula.",
  nao_encontrado: "Este membro não é da sua célula.",
  nascimento_invalido: "Informe a data de nascimento (dd/mm/aaaa).",
  batismo_invalido: "Diga se é batizado. A data é opcional (dd/mm/aaaa).",
  conjuge_invalido: "Escolha o cônjuge na lista ou escreva o nome.",
} as const;

export async function salvarCadastro(celulaId: string, pessoaId: string, _anterior: Resposta, form: FormData): Promise<Resposta> {
  const s = await exigirSessao();
  const t = (c: string) => String(form.get(c) ?? "").trim();
  const r = await completarCadastro(s.ator, celulaId, pessoaId, { nascimento: t("nascimento"), batizado: t("batizado"), batismo: t("batismo"), conjuge: lerConjuge(form) }, new Date(), db);
  if (!r.ok) return { erro: MENSAGENS[r.erro] };
  revalidatePath(`/celulas/${celulaId}`);
  revalidatePath("/");
  redirect(`/celulas/${celulaId}?salvo=${pessoaId}#membros`);
}
