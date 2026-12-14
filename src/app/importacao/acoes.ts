"use server";

import { revalidatePath } from "next/cache";
import { confirmarImportacao, previsualizarImportacao, type Previa } from "@/importacao/importarMembros";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";

const LIMITE_BYTES = 2_000_000;

export async function previa(csv: string): Promise<Previa> {
  if (csv.length > LIMITE_BYTES) return { ok: false, erro: "Planilha grande demais (máx. 2 MB)." };
  const s = await exigirSessao();
  return previsualizarImportacao(s.ator, s.igrejaId, csv, db);
}

export async function confirmar(csv: string) {
  if (csv.length > LIMITE_BYTES) return { ok: false as const, erro: "Planilha grande demais (máx. 2 MB)." };
  const s = await exigirSessao();
  const r = await confirmarImportacao(s.ator, s.igrejaId, csv, db);
  if (r.ok) revalidatePath("/dashboard");
  return r;
}
