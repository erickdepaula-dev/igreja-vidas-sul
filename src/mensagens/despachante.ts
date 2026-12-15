import type { PrismaClient } from "../generated/prisma/client";
import { FUSO_IGREJA, partesNoFuso, proximoHorarioEnvio } from "../dominio/janelaDeEnvio";
import { intervaloAleatorioMs, processarProximoEnvioAviso } from "../pastor/avisos";
import { processarParabens } from "./aniversarios";
import { garantirModelos } from "./modelosPadrao";
import { processarBoasVindas } from "./processarBoasVindas";
import type { WhatsAppSender } from "./whatsapp";

const HORA = 3_600_000;
/** Boas-vindas saem 24h depois da visita; visitas com mais de 7 dias não recebem mais (evita mensagem atrasada). */
export const ESPERA_BOAS_VINDAS_MS = 24 * HORA;
export const LIMITE_BOAS_VINDAS_MS = 7 * 24 * HORA;
const PAUSA_APOS_ERRO_MS = 15 * 60_000;

/** Estado em memória entre ciclos (ritmo dos envios e falhas recentes). Reiniciar o app só adianta o próximo envio. */
export type Memoria = {
  proximoEnvioEm: number;
  parabensFeitoEm: string | null;
  pausadoAte: Map<string, number>;
};

export const novaMemoria = (): Memoria => ({ proximoEnvioEm: 0, parabensFeitoEm: null, pausadoAte: new Map() });

export type ResultadoCiclo = "fora_da_janela" | "aguardando_intervalo" | "boas_vindas" | "aviso_lider" | "aviso" | "nada";

/**
 * Um ciclo de envio de uma igreja. Manda no máximo UMA mensagem "em massa" por vez,
 * respeitando a janela 9h–20h e um intervalo aleatório de 20–40 s (protege o número).
 */
export async function cicloDeEnvio(
  igrejaId: string,
  agora: Date,
  deps: { db: PrismaClient; whatsapp: WhatsAppSender; memoria: Memoria; intervaloMs?: () => number },
): Promise<ResultadoCiclo> {
  const { db, memoria } = deps;
  if (proximoHorarioEnvio(agora).getTime() !== agora.getTime()) return "fora_da_janela";
  await garantirModelos(igrejaId, db);

  // Parabéns: uma vez por dia (o domínio já evita repetir por pessoa/ano).
  const hoje = partesNoFuso(agora, FUSO_IGREJA);
  const dia = `${hoje.ano}-${hoje.mes}-${hoje.dia}`;
  if (memoria.parabensFeitoEm !== dia && (memoria.pausadoAte.get("parabens") ?? 0) <= agora.getTime()) {
    try {
      await processarParabens(igrejaId, agora, deps);
      memoria.parabensFeitoEm = dia;
    } catch (e) {
      memoria.pausadoAte.set("parabens", agora.getTime() + PAUSA_APOS_ERRO_MS);
      console.error("[whatsapp] parabéns falhou", e);
    }
  }

  if (agora.getTime() < memoria.proximoEnvioEm) return "aguardando_intervalo";
  const intervalo = deps.intervaloMs ?? intervaloAleatorioMs;

  // 1) Boas-vindas (prioridade: chegam 24h depois da visita).
  const pausados = [...memoria.pausadoAte].filter(([, ate]) => ate > agora.getTime()).map(([id]) => id);
  const pessoa = await db.pessoa.findFirst({
    where: {
      igrejaId, consentimentoEm: { not: null }, optOutEm: null, id: { notIn: pausados },
      envios: { none: { chave: "boas_vindas" } },
      visitas: { some: { em: { lte: new Date(agora.getTime() - ESPERA_BOAS_VINDAS_MS), gte: new Date(agora.getTime() - LIMITE_BOAS_VINDAS_MS) } } },
    },
    orderBy: { criadoEm: "asc" },
    select: { id: true },
  });
  if (pessoa) {
    memoria.proximoEnvioEm = agora.getTime() + intervalo();
    try {
      await processarBoasVindas({ pessoaId: pessoa.id }, deps);
    } catch (e) {
      memoria.pausadoAte.set(pessoa.id, agora.getTime() + PAUSA_APOS_ERRO_MS);
      console.error("[whatsapp] boas-vindas falhou", e);
    }
    return "boas_vindas";
  }

  // 2) Aviso ao líder de quem o pastor encaminhou depois das boas-vindas (fila "sem célula").
  //    Sem filtro de consentimento de propósito: a mensagem vai para o líder, não para o visitante.
  const atrasado = await db.pessoa.findFirst({
    where: {
      igrejaId, optOutEm: null, id: { notIn: pausados },
      AND: [{ envios: { some: { chave: "boas_vindas" } } }, { envios: { none: { chave: "aviso_lider" } } }],
      encaminhamento: { celulaId: { not: null }, canceladoEm: null },
    },
    select: { id: true },
  });
  if (atrasado) {
    memoria.proximoEnvioEm = agora.getTime() + intervalo();
    try {
      await processarBoasVindas({ pessoaId: atrasado.id }, deps);
    } catch (e) {
      memoria.pausadoAte.set(atrasado.id, agora.getTime() + PAUSA_APOS_ERRO_MS);
      console.error("[whatsapp] aviso ao líder falhou", e);
    }
    return "aviso_lider";
  }

  // 3) Avisos do pastor, um destinatário por vez.
  const aviso = await db.aviso.findFirst({
    where: { igrejaId, envios: { some: { status: "pendente" } } },
    orderBy: { criadoEm: "asc" },
    select: { id: true },
  });
  if (aviso) {
    const passo = await processarProximoEnvioAviso(aviso.id, agora, { ...deps, intervaloMs: intervalo });
    if ("proximoEm" in passo) memoria.proximoEnvioEm = passo.proximoEm.getTime();
    return "aviso";
  }
  return "nada";
}
