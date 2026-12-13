import type { ChaveModelo, PrismaClient } from "../generated/prisma/client";
import { celulaMaisProxima } from "../dominio/celulaMaisProxima";
import { comRodape } from "./rodape";
import { paraWhatsApp, preencherModelo, telefoneLegivel, type WhatsAppSender } from "./whatsapp";

export const RAIO_PADRAO_KM = 3;

export type ResultadoBoasVindas =
  | { resultado: "encaminhado"; celula: string }
  | { resultado: "sem_celula" }
  | { resultado: "ignorado_opt_out" };

type Deps = { db: PrismaClient; whatsapp: WhatsAppSender; raioKm?: number };

/**
 * Job de 24h após o cadastro. Idempotente: cada mensagem é registrada em
 * MensagemEnviada, então um retry (pg-boss) só envia o que faltou.
 * Erro de envio é relançado para o pg-boss tentar de novo.
 */
export async function processarBoasVindas(job: { pessoaId: string }, deps: Deps): Promise<ResultadoBoasVindas> {
  const { db } = deps;
  const pessoa = await db.pessoa.findUniqueOrThrow({
    where: { id: job.pessoaId },
    include: { envios: true, encaminhamento: { include: { celula: true } } },
  });
  if (pessoa.optOutEm) return { resultado: "ignorado_opt_out" };

  const encaminhamento = pessoa.encaminhamento ?? (await encaminhar(pessoa, deps));
  const celula = encaminhamento.celula;

  const modelos = await db.mensagemModelo.findMany({ where: { igrejaId: pessoa.igrejaId } });
  const texto = (chave: ChaveModelo) => {
    const m = modelos.find((x) => x.chave === chave);
    if (!m) throw new Error(`Modelo de mensagem "${chave}" não configurado`);
    return m.texto;
  };
  const jaEnviada = new Set(pessoa.envios.map((e) => e.chave));

  const enviarUmaVez = async (chave: ChaveModelo, para: string, mensagem: string) => {
    if (jaEnviada.has(chave)) return;
    await deps.whatsapp.enviar(para, mensagem);
    await db.mensagemEnviada.create({ data: { pessoaId: pessoa.id, chave } });
  };

  await enviarUmaVez(
    "boas_vindas",
    paraWhatsApp(pessoa.telefone),
    await comRodape(
      preencherModelo(texto("boas_vindas"), { nome: pessoa.nome, lider: celula?.liderNome ?? "Nossa equipe" }),
      pessoa.igrejaId,
      db,
    ),
  );

  if (!celula) return { resultado: "sem_celula" };

  await enviarUmaVez(
    "aviso_lider",
    paraWhatsApp(celula.liderTelefone),
    preencherModelo(texto("aviso_lider"), { nome: pessoa.nome, telefone: telefoneLegivel(pessoa.telefone) }),
  );
  return { resultado: "encaminhado", celula: celula.nome };
}

async function encaminhar(
  pessoa: { id: string; igrejaId: string; latitude: number | null; longitude: number | null },
  deps: Deps,
) {
  let escolhida: { id: string; distanciaKm: number } | null = null;
  if (pessoa.latitude !== null && pessoa.longitude !== null) {
    const celulas = await deps.db.celula.findMany({ where: { igrejaId: pessoa.igrejaId } });
    escolhida = celulaMaisProxima(
      { lat: pessoa.latitude, lng: pessoa.longitude },
      celulas.flatMap((c) => (c.latitude !== null && c.longitude !== null ? [{ id: c.id, coord: { lat: c.latitude, lng: c.longitude } }] : [])),
      deps.raioKm ?? RAIO_PADRAO_KM,
    );
  }
  return deps.db.encaminhamento.create({
    data: { pessoaId: pessoa.id, celulaId: escolhida?.id ?? null, distanciaKm: escolhida?.distanciaKm ?? null },
    include: { celula: true },
  });
}
