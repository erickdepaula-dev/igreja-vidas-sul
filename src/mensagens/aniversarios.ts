import type { PrismaClient } from "../generated/prisma/client";
import { FUSO_IGREJA, partesNoFuso } from "../dominio/janelaDeEnvio";
import { comRodape } from "./rodape";
import { paraWhatsApp, preencherModelo, type WhatsAppSender } from "./whatsapp";

export type Aniversariante = { pessoaId: string; nome: string; dia: number };

const bissexto = (ano: number) => (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;

async function membrosComNascimento(igrejaId: string, db: PrismaClient, celulaId?: string) {
  return db.pessoa.findMany({
    where: {
      igrejaId, status: "membro", dataNascimento: { not: null },
      ...(celulaId ? { celulas: { some: { celulaId } } } : {}),
    },
  });
}

/** Aniversariantes de "YYYY-MM" (dashboard do pastor; com celulaId, painel do líder). */
export async function aniversariantesDoMes(
  igrejaId: string,
  filtro: { mes: string; celulaId?: string },
  db: PrismaClient,
): Promise<Aniversariante[]> {
  const mes = Number(filtro.mes.slice(5, 7));
  return (await membrosComNascimento(igrejaId, db, filtro.celulaId))
    .filter((p) => p.dataNascimento && p.dataNascimento.getUTCMonth() + 1 === mes)
    .map((p) => ({ pessoaId: p.id, nome: p.nome, dia: p.dataNascimento?.getUTCDate() ?? 0 }))
    .sort((a, b) => a.dia - b.dia);
}

/** Job diário das 9h. Idempotente por ano; respeita opt-out; 29/02 vira 28/02 em ano comum. */
export async function processarParabens(
  igrejaId: string,
  agora: Date,
  deps: { db: PrismaClient; whatsapp: WhatsAppSender },
): Promise<{ enviados: number }> {
  const { db } = deps;
  const hoje = partesNoFuso(agora, FUSO_IGREJA);
  const fazHoje = (nasc: Date) => {
    const m = nasc.getUTCMonth() + 1;
    const d = nasc.getUTCDate();
    if (m === hoje.mes && d === hoje.dia) return true;
    return m === 2 && d === 29 && hoje.mes === 2 && hoje.dia === 28 && !bissexto(hoje.ano);
  };

  const pessoas = (await membrosComNascimento(igrejaId, db)).filter(
    (p) => p.optOutEm === null && p.consentimentoEm !== null && p.dataNascimento !== null && fazHoje(p.dataNascimento),
  );
  if (pessoas.length === 0) return { enviados: 0 };

  const modelo = await db.mensagemModelo.findUnique({ where: { igrejaId_chave: { igrejaId, chave: "parabens" } } });
  if (!modelo) throw new Error('Modelo de mensagem "parabens" não configurado');

  const referencia = String(hoje.ano);
  let enviados = 0;
  for (const p of pessoas) {
    const ja = await db.mensagemEnviada.findUnique({
      where: { pessoaId_chave_referencia: { pessoaId: p.id, chave: "parabens", referencia } },
    });
    if (ja) continue;
    await deps.whatsapp.enviar(paraWhatsApp(p.telefone), await comRodape(preencherModelo(modelo.texto, { nome: p.nome }), igrejaId, db));
    await db.mensagemEnviada.create({ data: { pessoaId: p.id, chave: "parabens", referencia } });
    enviados += 1;
  }
  return { enviados };
}
