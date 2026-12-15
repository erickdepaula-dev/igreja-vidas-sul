"use server";

import { revalidatePath } from "next/cache";
import { atualizarStatusVisitante, registrarAceiteMembro } from "@/celulas/acompanharVisitante";
import { cadastrarMembroPeloLider } from "@/celulas/cadastrarMembroPeloLider";
import { definirEnderecoCelula } from "@/celulas/enderecoCelula";
import { definirHorarioCelula } from "@/celulas/horarioCelula";
import { registrarPresenca } from "@/celulas/presenca";
import { adicionarVisitanteNaCelula } from "@/celulas/visitanteNaCelula";
import { hojeNaIgreja } from "@/componentes/ui";
import type { StatusPessoa } from "@/generated/prisma/enums";
import { geocodificarViaCepNominatim } from "@/integracoes/geocodificador";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";

export type Estado = { tipo: "inicial" } | { tipo: "ok"; mensagem: string; rodada: number } | { tipo: "erro"; mensagem: string };

const texto = (form: FormData, campo: string) => String(form.get(campo) ?? "").trim();
const ok = (anterior: Estado, mensagem: string): Estado => ({ tipo: "ok", mensagem, rodada: anterior.tipo === "ok" ? anterior.rodada + 1 : 1 });
const atualizar = (celulaId: string) => {
  revalidatePath(`/celulas/${celulaId}`);
  revalidatePath("/dashboard");
};

export async function salvarPresenca(celulaId: string, anterior: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const data = texto(form, "data");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return { tipo: "erro", mensagem: "Escolha a data do encontro." };
  if (data > hojeNaIgreja()) return { tipo: "erro", mensagem: "Não dá para marcar presença de um encontro futuro." };
  const presentes = form.getAll("presente").map(String);
  const r = await registrarPresenca(s.ator, { celulaId, data, presentes }, db);
  if (!r.ok) return { tipo: "erro", mensagem: r.erro === "data_invalida" ? "Data inválida." : "Você não tem permissão nesta célula." };
  atualizar(celulaId);
  return ok(anterior, `Presença salva: ${r.presentes} presente(s), ${r.faltas} falta(s).`);
}

export async function mudarStatusVisitante(celulaId: string, form: FormData) {
  const s = await exigirSessao();
  await atualizarStatusVisitante(s.ator, celulaId, texto(form, "pessoaId"), texto(form, "status") as StatusPessoa, hojeNaIgreja(), db);
  atualizar(celulaId);
}

export async function registrarAceite(celulaId: string, form: FormData) {
  const s = await exigirSessao();
  await registrarAceiteMembro(s.ator, s.usuarioId, celulaId, texto(form, "pessoaId"), new Date(), db);
  atualizar(celulaId);
}

export async function novoMembro(celulaId: string, anterior: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const r = await cadastrarMembroPeloLider(
    s.ator, s.usuarioId, celulaId,
    { nome: texto(form, "nome"), telefone: texto(form, "telefone"), nascimento: texto(form, "nascimento"), consentimento: form.get("consentimento") === "on" },
    db,
  );
  if (!r.ok) {
    const msg = { sem_permissao: "Você não tem permissão nesta célula.", telefone_invalido: "Telefone inválido. Use DDD + número.", dados_invalidos: "Confira o nome e a data de nascimento (dd/mm/aaaa)." };
    return { tipo: "erro", mensagem: msg[r.erro] };
  }
  atualizar(celulaId);
  return ok(anterior, `${texto(form, "nome")} agora é membro da célula.`);
}

export async function salvarLocalEHorario(celulaId: string, anterior: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const h = await definirHorarioCelula(s.ator, celulaId, { diaSemana: Number(texto(form, "diaSemana")), horario: texto(form, "horario") }, db);
  if (!h.ok) return { tipo: "erro", mensagem: h.erro === "sem_permissao" ? "Você não tem permissão nesta célula." : "Horário inválido (ex.: 20:00)." };

  const cep = texto(form, "cep");
  if (cep) {
    const e = await definirEnderecoCelula(s.ator, celulaId, { cep, numero: texto(form, "numero") }, { db, geocodificar: geocodificarViaCepNominatim });
    if (!e.ok) {
      const msg = { sem_permissao: "Você não tem permissão nesta célula.", cep_invalido: "CEP deve ter 8 números.", endereco_nao_localizado: "Não encontramos esse endereço. Confira o CEP e o número." };
      return { tipo: "erro", mensagem: msg[e.erro] };
    }
  }
  atualizar(celulaId);
  return ok(anterior, "Dados da célula salvos.");
}

export async function visitanteNaReuniao(celulaId: string, data: string, anterior: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  if (data > hojeNaIgreja()) return { tipo: "erro", mensagem: "Não dá para registrar visitante em encontro futuro." };
  const r = await adicionarVisitanteNaCelula(
    s.ator, s.usuarioId,
    { celulaId, data, nome: texto(form, "nome"), telefone: texto(form, "telefone"), consentimento: form.get("consentimento") === "on" },
    new Date(), db,
  );
  if (!r.ok) {
    const msg = { sem_permissao: "Você não tem permissão nesta célula.", telefone_invalido: "Telefone inválido. Use DDD + número.", dados_invalidos: "Informe o nome." };
    return { tipo: "erro", mensagem: msg[r.erro] };
  }
  atualizar(celulaId);
  return ok(anterior, r.jaCadastrado
    ? `${texto(form, "nome")} já estava cadastrado: presença marcada neste encontro.`
    : `${texto(form, "nome")} adicionado com presença neste encontro. Agora aparece em Visitantes encaminhados.`);
}
