import type { PrismaClient } from "../generated/prisma/client";
import { pode, type Ator } from "../acesso/pode";
import { FUSO_IGREJA, instanteLocal, partesNoFuso, proximoHorarioEnvio } from "../dominio/janelaDeEnvio";
import { comRodape } from "../mensagens/rodape";
import { paraWhatsApp, type WhatsAppSender } from "../mensagens/whatsapp";

/** Espaço aleatório entre mensagens (20–40 s): reduz o risco de banimento do número. */
export const intervaloAleatorioMs = () => 20_000 + Math.floor(Math.random() * 20_000);

const destinatarios = (igrejaId: string) => ({
  igrejaId, status: "membro" as const, consentimentoEm: { not: null }, optOutEm: null,
});

/** Prévia: quantas pessoas receberiam um aviso agora. */
export function destinatariosDeAviso(igrejaId: string, db: PrismaClient): Promise<number> {
  return db.pessoa.count({ where: destinatarios(igrejaId) });
}

export type ResultadoCriarAviso =
  | { ok: true; avisoId: string; destinatarios: number }
  | { ok: false; erro: "sem_permissao" | "texto_vazio" | "limite_diario" };

/** Cria o aviso e a lista de envio. O envio em si é feito aos poucos pela fila. */
export async function criarAviso(
  ator: Ator,
  igrejaId: string,
  criadoPorId: string,
  texto: string,
  agora: Date,
  db: PrismaClient,
): Promise<ResultadoCriarAviso> {
  if (!pode(ator, "dashboard:ver")) return { ok: false, erro: "sem_permissao" };
  const limpo = texto.trim();
  if (!limpo) return { ok: false, erro: "texto_vazio" };

  const hoje = partesNoFuso(agora, FUSO_IGREJA);
  const inicioDoDia = instanteLocal(hoje.ano, hoje.mes, hoje.dia, 0, FUSO_IGREJA);
  if (await db.aviso.count({ where: { igrejaId, criadoEm: { gte: inicioDoDia } } })) {
    return { ok: false, erro: "limite_diario" };
  }

  const pessoas = await db.pessoa.findMany({ where: destinatarios(igrejaId), select: { id: true } });
  const aviso = await db.aviso.create({
    data: {
      igrejaId, texto: limpo, criadoPorId, criadoEm: agora,
      envios: { create: pessoas.map((p) => ({ pessoaId: p.id })) },
    },
  });
  return { ok: true, avisoId: aviso.id, destinatarios: pessoas.length };
}

export type PassoEnvio =
  | { status: "enviado" | "falhou" | "aguardando_janela"; proximoEm: Date }
  | { status: "concluido" };

/** Job da fila: envia UM aviso pendente e diz quando rodar de novo. */
export async function processarProximoEnvioAviso(
  avisoId: string,
  agora: Date,
  deps: { db: PrismaClient; whatsapp: WhatsAppSender; intervaloMs?: () => number },
): Promise<PassoEnvio> {
  const { db } = deps;
  const permitido = proximoHorarioEnvio(agora);
  if (permitido.getTime() !== agora.getTime()) {
    const resta = await db.avisoEnvio.count({ where: { avisoId, status: "pendente" } });
    return resta ? { status: "aguardando_janela", proximoEm: permitido } : { status: "concluido" };
  }

  for (;;) {
    const envio = await db.avisoEnvio.findFirst({
      where: { avisoId, status: "pendente" },
      include: { pessoa: true, aviso: true },
      orderBy: { pessoa: { telefone: "asc" } },
    });
    if (!envio) return { status: "concluido" };

    // Quem respondeu SAIR depois da criação do aviso deixa de ser destinatário.
    if (envio.pessoa.optOutEm) {
      await db.avisoEnvio.delete({ where: { avisoId_pessoaId: { avisoId, pessoaId: envio.pessoaId } } });
      continue;
    }

    const proximoEm = new Date(agora.getTime() + (deps.intervaloMs ?? intervaloAleatorioMs)());
    try {
      const texto = await comRodape(envio.aviso.texto, envio.aviso.igrejaId, db);
      await deps.whatsapp.enviar(paraWhatsApp(envio.pessoa.telefone), texto);
      await db.avisoEnvio.update({
        where: { avisoId_pessoaId: { avisoId, pessoaId: envio.pessoaId } },
        data: { status: "enviado", enviadoEm: agora },
      });
      return { status: "enviado", proximoEm };
    } catch {
      await db.avisoEnvio.update({
        where: { avisoId_pessoaId: { avisoId, pessoaId: envio.pessoaId } },
        data: { status: "falhou" },
      });
      return { status: "falhou", proximoEm };
    }
  }
}

export async function progressoAviso(avisoId: string, db: PrismaClient) {
  const grupos = await db.avisoEnvio.groupBy({ by: ["status"], where: { avisoId }, _count: true });
  const n = (s: "pendente" | "enviado" | "falhou") => grupos.find((g) => g.status === s)?._count ?? 0;
  return { total: n("pendente") + n("enviado") + n("falhou"), enviados: n("enviado"), falharam: n("falhou"), pendentes: n("pendente") };
}
