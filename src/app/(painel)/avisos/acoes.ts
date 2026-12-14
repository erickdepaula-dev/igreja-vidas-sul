"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { criarAviso } from "@/pastor/avisos";

export type EstadoAviso =
  | { tipo: "inicial" }
  | { tipo: "ok"; destinatarios: number }
  | { tipo: "erro"; mensagem: string; texto: string };

const MENSAGENS = {
  sem_permissao: "Só o pastor pode enviar avisos.",
  texto_vazio: "Escreva o aviso.",
  limite_diario: "Já foi enviado um aviso hoje. Para proteger o número do WhatsApp, o limite é 1 por dia.",
} as const;

export async function enviarAviso(_anterior: EstadoAviso, form: FormData): Promise<EstadoAviso> {
  const texto = String(form.get("texto") ?? "");
  const s = await exigirSessao();
  const r = await criarAviso(s.ator, s.igrejaId, s.usuarioId, texto, new Date(), db);
  if (!r.ok) return { tipo: "erro", mensagem: MENSAGENS[r.erro], texto };
  revalidatePath("/whatsapp");
  return { tipo: "ok", destinatarios: r.destinatarios };
}
