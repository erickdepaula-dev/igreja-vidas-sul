"use server";

import { headers } from "next/headers";
import { gerarConviteLider } from "@/acesso/conviteLider";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";

export type EstadoConvite = { tipo: "inicial" } | { tipo: "ok"; link: string; expiraEm: string } | { tipo: "erro"; mensagem: string };

export async function novoConvite(): Promise<EstadoConvite> {
  const s = await exigirSessao();
  const r = await gerarConviteLider(s.ator, s.igrejaId, s.usuarioId, new Date(), db);
  if (!r.ok) return { tipo: "erro", mensagem: "Só o pastor pode convidar líderes." };
  const base = process.env.BETTER_AUTH_URL ?? `https://${(await headers()).get("host")}`;
  return { tipo: "ok", link: `${base}/convite/${r.token}`, expiraEm: r.expiraEm.toISOString() };
}
