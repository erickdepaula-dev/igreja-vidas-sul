"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hojeNaIgreja } from "@/componentes/ui";
import type { StatusPessoa } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { lerConjuge } from "@/pessoas/conjuge";
import { editarPessoa } from "@/pessoas/pessoas";

export type Resposta = { ok: true } | { ok: false; erro: string } | null;

const MENSAGENS = {
  sem_permissao: "Só o pastor edita pessoas.",
  dados_invalidos: "Confira o nome e a data de nascimento (dd/mm/aaaa).",
  telefone_invalido: "Telefone inválido. Use DDD + número.",
  telefone_em_uso: "Já existe outra pessoa com esse telefone.",
  celula_invalida: "Célula não encontrada.",
  batismo_invalido: "Confira a data do batismo (dd/mm/aaaa) ou deixe em branco.",
  conjuge_invalido: "Escolha o cônjuge na lista ou escreva o nome.",
} as const;

export async function salvarPessoa(pessoaId: string, _anterior: Resposta, form: FormData): Promise<Resposta> {
  const s = await exigirSessao();
  const t = (c: string) => String(form.get(c) ?? "").trim();
  const r = await editarPessoa(
    s.ator, s.igrejaId, pessoaId,
    { nome: t("nome"), telefone: t("telefone"), nascimento: t("nascimento"), celulaId: t("celulaId"), status: t("status") as StatusPessoa, batizado: t("batizado"), batismo: t("batismo"), conjuge: lerConjuge(form) },
    hojeNaIgreja(), db,
  );
  if (!r.ok) return { ok: false, erro: MENSAGENS[r.erro] };
  revalidatePath(`/pessoas/${pessoaId}`);
  revalidatePath("/pessoas");
  redirect(`/pessoas?salvo=${encodeURIComponent(t("nome"))}`);
}
