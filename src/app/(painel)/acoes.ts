"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { criarCelulaDoLider } from "@/celulas/criarCelulaDoLider";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";

export type Resposta = { erro: string } | null;

const MENSAGENS = {
  sem_permissao: "Só líderes podem criar célula.",
  ja_tem_celula: "Você já tem uma célula.",
  dados_invalidos: "Preencha o nome, o dia e o horário da célula.",
} as const;

export async function novaCelula(_anterior: Resposta, form: FormData): Promise<Resposta> {
  const s = await exigirSessao();
  const r = await criarCelulaDoLider(
    s.ator, s.usuarioId,
    { nome: String(form.get("nome") ?? ""), diaSemana: Number(form.get("diaSemana")), horario: String(form.get("horario") ?? "") },
    db,
  );
  if (!r.ok) return { erro: MENSAGENS[r.erro] };
  revalidatePath("/", "layout");
  // Próximo passo: informar o endereço, sem ele a célula não recebe visitantes.
  redirect(`/celulas/${r.celulaId}#dados`);
}
