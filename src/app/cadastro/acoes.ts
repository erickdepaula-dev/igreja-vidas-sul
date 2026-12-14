"use server";

import { headers } from "next/headers";
import { geocodificarViaCepNominatim } from "@/integracoes/geocodificador";
import { db } from "@/lib/db";
import { criarLimite } from "@/lib/limiteDeEnvios";
import { cadastroPublicoMembro } from "@/publico/cadastroMembro";

export type ValoresCadastro = { nome: string; telefone: string; cep: string; numero: string; nascimento: string; celulaId: string; aceite: boolean };
export type EstadoCadastro =
  | { tipo: "inicial" }
  | { tipo: "erro"; mensagem: string; valores: ValoresCadastro }
  | { tipo: "ok"; nome: string };

/** 5 cadastros a cada 10 minutos por IP (uma família no mesmo Wi-Fi passa; robô não). */
const limitePorIp = criarLimite(5, 10 * 60_000);
/** Quem envia em menos de 3 s depois de abrir a página é robô. */
const TEMPO_MINIMO_MS = 3_000;

const MENSAGENS = {
  aceite_obrigatorio: "Marque a caixa de autorização para continuar.",
  telefone_invalido: "Telefone inválido. Use DDD + número, ex.: (11) 98765-4321.",
  celula_invalida: "Escolha o seu líder de célula.",
  dados_invalidos: "Confira o nome e a data de nascimento (dd/mm/aaaa).",
} as const;

export async function enviarCadastro(_anterior: EstadoCadastro, form: FormData): Promise<EstadoCadastro> {
  const t = (c: string) => String(form.get(c) ?? "").trim();
  const valores: ValoresCadastro = {
    nome: t("nome"), telefone: t("telefone"), cep: t("cep"), numero: t("numero"), nascimento: t("nascimento"),
    celulaId: t("celulaId"), aceite: form.get("aceite") === "on",
  };
  const erro = (mensagem: string): EstadoCadastro => ({ tipo: "erro", mensagem, valores });

  // Armadilhas para robôs: campo invisível preenchido ou envio rápido demais. Finge sucesso.
  const abertoEm = Number(t("abertoEm"));
  if (t("site") || !abertoEm || Date.now() - abertoEm < TEMPO_MINIMO_MS) return { tipo: "ok", nome: valores.nome };

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "desconhecido";
  if (!limitePorIp.permitir(ip)) return erro("Muitos cadastros seguidos deste aparelho. Aguarde alguns minutos e tente de novo.");

  const igreja = await db.igreja.findFirst({ select: { id: true } });
  if (!igreja) return erro("Cadastro indisponível no momento.");

  const r = await cadastroPublicoMembro(igreja.id, valores, { db, geocodificar: geocodificarViaCepNominatim });
  if (!r.ok) return erro(MENSAGENS[r.erro]);
  return { tipo: "ok", nome: valores.nome.split(" ")[0] ?? valores.nome };
}
