"use server";

import { pode } from "@/acesso/pode";
import { geocodificarViaCepNominatim } from "@/integracoes/geocodificador";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { cadastrarVisitante } from "@/visitantes/cadastrarVisitante";

export type EstadoVisitante =
  | { tipo: "inicial" }
  | { tipo: "erro"; mensagem: string }
  | { tipo: "ok"; nome: string; jaVeio: boolean; semLocalizacao: boolean };

const MENSAGENS = {
  consentimento_obrigatorio: "Marque que o visitante autorizou o contato.",
  telefone_invalido: "Telefone inválido. Use DDD + número, ex.: (11) 98765-4321.",
} as const;

export async function salvarVisitante(_anterior: EstadoVisitante, form: FormData): Promise<EstadoVisitante> {
  const sessao = await exigirSessao();
  if (!pode(sessao.ator, "visitante:cadastrar")) return { tipo: "erro", mensagem: "Você não tem permissão para cadastrar visitantes." };

  const texto = (campo: string) => String(form.get(campo) ?? "").trim();
  const nome = texto("nome");
  const cep = texto("cep").replace(/\D/g, "");
  if (!nome) return { tipo: "erro", mensagem: "Informe o nome." };
  if (cep.length !== 8) return { tipo: "erro", mensagem: "CEP deve ter 8 números." };

  const r = await cadastrarVisitante(
    { igrejaId: sessao.igrejaId, nome, telefone: texto("telefone"), cep, numero: texto("numero"), consentimento: form.get("consentimento") === "on" },
    sessao.usuarioId,
    { db, geocodificar: geocodificarViaCepNominatim },
  );
  if (!r.ok) return { tipo: "erro", mensagem: MENSAGENS[r.erro] };
  return { tipo: "ok", nome, jaVeio: !r.novaPessoa, semLocalizacao: r.semLocalizacao };
}
