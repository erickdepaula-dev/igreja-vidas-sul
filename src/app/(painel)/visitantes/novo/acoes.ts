"use server";

import { revalidatePath } from "next/cache";
import { pode } from "@/acesso/pode";
import { geocodificarViaCepNominatim } from "@/integracoes/geocodificador";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { cadastrarVisitante } from "@/visitantes/cadastrarVisitante";

/** O que foi digitado: volta junto com o erro para o formulário não ficar em branco. */
export type ValoresVisitante = { nome: string; telefone: string; cep: string; numero: string; consentimento: boolean };

export type EstadoVisitante =
  | { tipo: "inicial" }
  | { tipo: "erro"; mensagem: string; valores: ValoresVisitante }
  | { tipo: "ok"; nome: string; jaVeio: boolean; semLocalizacao: boolean };

const MENSAGENS = {
  consentimento_obrigatorio: "Marque que o visitante autorizou o contato.",
  telefone_invalido: "Telefone inválido. Use DDD + número, ex.: (11) 98765-4321.",
} as const;

export async function salvarVisitante(_anterior: EstadoVisitante, form: FormData): Promise<EstadoVisitante> {
  const texto = (campo: string) => String(form.get(campo) ?? "").trim();
  const valores: ValoresVisitante = {
    nome: texto("nome"), telefone: texto("telefone"), cep: texto("cep"), numero: texto("numero"),
    consentimento: form.get("consentimento") === "on",
  };
  const erro = (mensagem: string): EstadoVisitante => ({ tipo: "erro", mensagem, valores });

  const sessao = await exigirSessao();
  if (!pode(sessao.ator, "visitante:cadastrar")) return erro("Você não tem permissão para cadastrar visitantes.");

  const nome = texto("nome");
  const cep = texto("cep").replace(/\D/g, "");
  if (!nome) return erro("Informe o nome.");
  if (cep.length !== 8) return erro("CEP deve ter 8 números.");

  const r = await cadastrarVisitante(
    { igrejaId: sessao.igrejaId, nome, telefone: texto("telefone"), cep, numero: texto("numero"), consentimento: valores.consentimento },
    sessao.usuarioId,
    { db, geocodificar: geocodificarViaCepNominatim },
  );
  if (!r.ok) return erro(MENSAGENS[r.erro]);
  revalidatePath("/visitantes/novo");
  return { tipo: "ok", nome, jaVeio: !r.novaPessoa, semLocalizacao: r.semLocalizacao };
}
