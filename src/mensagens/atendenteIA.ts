import type { Conversa, PrismaClient } from "../generated/prisma/client";
import { paraWhatsApp, type WhatsAppSender } from "./whatsapp";

export type RespostaIA = { resposta: string; transferir: boolean };
export type TurnoIA = { role: "user" | "assistant"; content: string };
/** Porta para o modelo de IA (Claude em produção; falso nos testes). */
export type GeradorDeResposta = (sistema: string, historico: TurnoIA[]) => Promise<RespostaIA>;

/** Limite de respostas da IA por conversa por dia: evita custo e loop com outro robô. */
export const LIMITE_RESPOSTAS_DIA = 40;
const HISTORICO_MAXIMO = 20;
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** 5511987654321 → 11987654321 (formato de Pessoa.telefone). */
export function telefoneDoWhatsApp(de: string): string {
  const d = de.replace(/\D/g, "");
  return d.length >= 12 && d.startsWith("55") ? d.slice(2) : d;
}

/** Guarda a mensagem recebida na conversa do telefone (cria a conversa no primeiro contato). */
export async function registrarMensagemRecebida(
  igrejaId: string,
  telefone: string,
  texto: string,
  nomeContato: string | null,
  db: PrismaClient,
): Promise<{ conversa: Conversa; em: Date }> {
  const agora = new Date();
  const conversa = await db.conversa.upsert({
    where: { igrejaId_telefone: { igrejaId, telefone } },
    create: { igrejaId, telefone, nomeContato, atualizadaEm: agora },
    update: { atualizadaEm: agora, ...(nomeContato ? { nomeContato } : {}) },
  });
  await db.mensagemConversa.create({ data: { conversaId: conversa.id, autor: "contato", texto, em: agora } });
  if (conversa.modo === "humano") {
    await db.conversa.update({ where: { id: conversa.id }, data: { naoLida: true } });
  }
  return { conversa, em: agora };
}

export type ResultadoIA = "desligada" | "com_pessoa" | "respondida" | "transferida" | "limite";

type Deps = { db: PrismaClient; whatsapp: WhatsAppSender; gerar: GeradorDeResposta; agora?: Date };
/** Pausa antes de responder: junta mensagens mandadas em sequência numa resposta só. */
export const ESPERA_ANTES_DE_RESPONDER_MS = 3_000;

/** Responde a última mensagem da conversa com a IA, ou passa para uma pessoa da equipe. */
export async function responderComIA(conversaId: string, deps: Deps, recebidaEm?: Date): Promise<ResultadoIA> {
  const { db } = deps;
  const agora = deps.agora ?? new Date();
  const conversa = await db.conversa.findUniqueOrThrow({ where: { id: conversaId } });
  const config = await db.configuracaoIA.findUnique({ where: { igrejaId: conversa.igrejaId } });
  if (!config?.ativo) return "desligada";
  if (conversa.modo === "humano") return "com_pessoa";

  const mensagens = (
    await db.mensagemConversa.findMany({ where: { conversaId }, orderBy: { em: "desc" }, take: HISTORICO_MAXIMO })
  ).reverse();
  const ultima = mensagens.at(-1);
  if (!ultima || ultima.autor !== "contato") return "respondida";
  // Chegou mensagem mais nova: quem responde é o atendimento dela.
  if (recebidaEm && ultima.em.getTime() > recebidaEm.getTime()) return "respondida";

  const enviar = async (texto: string, autor: "ia") => {
    await deps.whatsapp.enviar(paraWhatsApp(conversa.telefone), texto);
    await db.mensagemConversa.create({ data: { conversaId, autor, texto, em: agora } });
  };
  const transferir = async () => {
    await enviar(config.mensagemTransferencia, "ia");
    await db.conversa.update({ where: { id: conversaId }, data: { modo: "humano", naoLida: true } });
    return "transferida" as const;
  };

  const minusculo = ultima.texto.toLocaleLowerCase("pt-BR");
  if (config.palavrasHumano.some((p) => p.trim() && minusculo.includes(p.trim().toLocaleLowerCase("pt-BR")))) {
    return transferir();
  }

  const inicioDoDia = new Date(agora.getTime() - 24 * 3_600_000);
  const respostasHoje = await db.mensagemConversa.count({ where: { conversaId, autor: "ia", em: { gte: inicioDoDia } } });
  if (respostasHoje >= LIMITE_RESPOSTAS_DIA) {
    await db.conversa.update({ where: { id: conversaId }, data: { modo: "humano", naoLida: true } });
    return "limite";
  }

  const sistema = await montarInstrucoes(conversa, config, db);
  const historico = paraTurnos(mensagens);
  let r: RespostaIA;
  try {
    r = await deps.gerar(sistema, historico);
  } catch (e) {
    console.error("[ia] falha ao gerar resposta", e);
    return transferir();
  }
  if (r.transferir || !r.resposta) return transferir();
  await enviar(r.resposta, "ia");
  return "respondida";
}

/** Histórico no formato do modelo: começa no contato; mensagens da equipe contam como da igreja. */
function paraTurnos(mensagens: { autor: string; texto: string }[]): TurnoIA[] {
  const turnos = mensagens.map((m) => ({ role: m.autor === "contato" ? ("user" as const) : ("assistant" as const), content: m.texto }));
  while (turnos[0]?.role === "assistant") turnos.shift();
  return turnos;
}

async function montarInstrucoes(
  conversa: Conversa,
  config: { nomeAtendente: string; instrucoes: string },
  db: PrismaClient,
): Promise<string> {
  const igreja = await db.igreja.findUniqueOrThrow({ where: { id: conversa.igrejaId } });
  const pessoa = await db.pessoa.findUnique({
    where: { igrejaId_telefone: { igrejaId: conversa.igrejaId, telefone: conversa.telefone } },
    include: { celulas: { include: { celula: true }, take: 1 } },
  });
  const celula = pessoa?.celulas[0]?.celula;
  const quem = pessoa
    ? [
        `Nome: ${pessoa.nome}.`,
        pessoa.status === "membro" ? "É membro da igreja." : "É visitante (ainda não é membro).",
        celula ? `Célula: ${celula.nome}, líder ${celula.liderNome}, toda ${DIAS[celula.diaSemana]} às ${celula.horario}.` : "",
      ].filter(Boolean).join(" ")
    : "Pessoa ainda não cadastrada na igreja.";

  return [
    `Você é ${config.nomeAtendente}, atendente virtual no WhatsApp da ${igreja.nome}, uma igreja evangélica.`,
    "Responda em português do Brasil, com carinho e respeito, em mensagens curtas de WhatsApp (até 3 frases curtas, sem markdown).",
    "Use somente as informações abaixo e o que a pessoa disser. Se não souber algo (horários, valores, eventos, endereços), diga que vai confirmar com a equipe e marque transferir=true. Nunca invente.",
    "Marque transferir=true também quando: a pessoa pedir para falar com o pastor ou com alguém; o assunto for pedido de oração urgente, luto, crise, saúde, violência, risco de vida, finanças pessoais ou aconselhamento; ou houver reclamação.",
    "Se houver risco de vida, além de transferir, oriente a ligar 188 (CVV) ou 190/192.",
    "Não peça nem repita dados pessoais (CPF, endereço, dados bancários). Não fale de política. Não prometa nada em nome do pastor.",
    "Quem quiser parar de receber mensagens deve responder SAIR.",
    "",
    "## Informações da igreja (escritas pelo pastor)",
    config.instrucoes.trim() || "(O pastor ainda não escreveu informações. Para qualquer dúvida específica, transfira.)",
    "",
    "## Quem está falando",
    quem,
  ].join("\n");
}
