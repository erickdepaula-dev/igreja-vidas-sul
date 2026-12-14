"use server";

import { revalidatePath } from "next/cache";
import { indicarCelula } from "@/celulas/semCelula";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";

export async function encaminhar(pessoaId: string, form: FormData) {
  const s = await exigirSessao();
  const celulaId = String(form.get("celulaId") ?? "");
  if (!celulaId) return;
  await indicarCelula(s.ator, s.igrejaId, pessoaId, celulaId, new Date(), db);
  revalidatePath("/sem-celula");
  revalidatePath("/dashboard");
}
