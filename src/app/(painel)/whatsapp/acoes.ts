"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { pode } from "@/acesso/pode";
import type { ChaveModelo, ProvedorIA } from "@/generated/prisma/enums";
import { ErroIA, geradorDoProvedor, PROVEDORES } from "@/integracoes/ia";
import {
  conexaoDaInstancia, criarInstancia, definirWebhook, desconectar, ErroEvolution, estado, evolutionConfigurada,
  numeroConectado, qrCode, remetenteEvolution,
} from "@/integracoes/evolution";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { MODELOS_PADRAO } from "@/mensagens/modelosPadrao";
import { paraWhatsApp } from "@/mensagens/whatsapp";
import { normalizarTelefone } from "@/visitantes/cadastrarVisitante";

export type Resposta = { ok: true; mensagem?: string } | { ok: false; erro: string };
export type StatusWhatsApp = { status: "sem_servidor" | "desconectado" | "conectando" | "conectado"; qr: string | null; numero: string | null; erro?: string };

async function sessaoPastor() {
  const s = await exigirSessao();
  if (!pode(s.ator, "dashboard:ver")) throw new Error("Só o pastor acessa a configuração do WhatsApp.");
  return s;
}

const urlWebhook = (token: string) => `${(process.env.BETTER_AUTH_URL ?? "").replace(/\/+$/, "")}/api/whatsapp/${token}`;
const mensagemDeErro = (e: unknown) => (e instanceof ErroEvolution ? e.message : "Erro inesperado. Tente de novo.");

/** A configuração da igreja (instância + token do webhook) é criada sozinha no primeiro uso. */
async function configDaIgreja(igrejaId: string) {
  return (
    (await db.configuracaoWhatsApp.findUnique({ where: { igrejaId } })) ??
    db.configuracaoWhatsApp.create({
      data: { igrejaId, instancia: `vidassul-${igrejaId.slice(-8)}`, webhookToken: randomBytes(24).toString("hex") },
    })
  );
}

/** Consulta o estado; com `conectar`, cria a instância se preciso e devolve o QR Code. */
export async function verificarConexao(conectar: boolean): Promise<StatusWhatsApp> {
  const s = await sessaoPastor();
  if (!evolutionConfigurada()) return { status: "sem_servidor", qr: null, numero: null };
  const config = await configDaIgreja(s.igrejaId);
  const c = conexaoDaInstancia(config.instancia);

  try {
    let e = await estado(c);
    if (e === "inexistente") {
      if (!conectar) return { status: "desconectado", qr: null, numero: null };
      await criarInstancia(c, urlWebhook(config.webhookToken));
      e = "connecting";
    } else if (conectar) {
      await definirWebhook(c, urlWebhook(config.webhookToken));
    }

    if (e === "open") {
      const numero = await numeroConectado(c);
      if (!config.conectado || numero !== config.numero) {
        await db.configuracaoWhatsApp.update({ where: { id: config.id }, data: { conectado: true, numero } });
      }
      return { status: "conectado", qr: null, numero };
    }
    if (config.conectado) await db.configuracaoWhatsApp.update({ where: { id: config.id }, data: { conectado: false } });
    if (!conectar && e === "close") return { status: "desconectado", qr: null, numero: null };
    return { status: "conectando", qr: await qrCode(c), numero: null };
  } catch (erro) {
    return { status: "desconectado", qr: null, numero: null, erro: mensagemDeErro(erro) };
  }
}

export async function desconectarWhatsApp(): Promise<Resposta> {
  const s = await sessaoPastor();
  const config = await db.configuracaoWhatsApp.findUnique({ where: { igrejaId: s.igrejaId } });
  if (!config) return { ok: false, erro: "WhatsApp não conectado." };
  try {
    await desconectar(conexaoDaInstancia(config.instancia));
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
  await db.configuracaoWhatsApp.update({ where: { id: config.id }, data: { conectado: false, numero: null } });
  revalidatePath("/whatsapp");
  return { ok: true, mensagem: "Número desconectado." };
}

export async function alternarEnvios(ativos: boolean): Promise<Resposta> {
  const s = await sessaoPastor();
  await db.configuracaoWhatsApp.update({ where: { igrejaId: s.igrejaId }, data: { enviosAtivos: ativos } });
  revalidatePath("/whatsapp");
  return { ok: true, mensagem: ativos ? "Envios automáticos ligados." : "Envios automáticos pausados." };
}

export async function enviarTeste(_anterior: Resposta | null, form: FormData): Promise<Resposta> {
  const s = await sessaoPastor();
  const telefone = normalizarTelefone(String(form.get("telefone") ?? ""));
  if (!telefone) return { ok: false, erro: "Telefone inválido. Use DDD + número." };
  const config = await db.configuracaoWhatsApp.findUnique({ where: { igrejaId: s.igrejaId } });
  if (!config?.conectado) return { ok: false, erro: "Conecte o WhatsApp primeiro." };
  try {
    await remetenteEvolution(conexaoDaInstancia(config.instancia)).enviar(paraWhatsApp(telefone), "Teste do app Vidas Sul: o WhatsApp está funcionando. ✅");
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
  return { ok: true, mensagem: "Mensagem de teste enviada." };
}

const CHAVES: ChaveModelo[] = ["boas_vindas", "aviso_lider", "parabens", "rodape"];

export async function salvarModelos(_anterior: Resposta | null, form: FormData): Promise<Resposta> {
  const s = await sessaoPastor();
  for (const chave of CHAVES) {
    const texto = String(form.get(chave) ?? "").trim() || MODELOS_PADRAO[chave];
    await db.mensagemModelo.upsert({
      where: { igrejaId_chave: { igrejaId: s.igrejaId, chave } },
      create: { igrejaId: s.igrejaId, chave, texto },
      update: { texto },
    });
  }
  revalidatePath("/whatsapp");
  return { ok: true, mensagem: "Textos salvos." };
}

export async function salvarIA(_anterior: Resposta | null, form: FormData): Promise<Resposta> {
  const s = await sessaoPastor();
  const t = (c: string) => String(form.get(c) ?? "").trim();
  const palavrasHumano = t("palavrasHumano").split(",").map((p) => p.trim()).filter(Boolean).slice(0, 20);
  const provedor = (t("provedor") in PROVEDORES ? t("provedor") : "anthropic") as ProvedorIA;
  const atual = await db.configuracaoIA.findUnique({ where: { igrejaId: s.igrejaId } });
  // Chave vazia mantém a salva (a tela nunca mostra a chave inteira). Trocar de provedor exige chave nova.
  const chaveApi = t("chaveApi") || (atual?.provedor === provedor ? atual.chaveApi : null);
  const dados = {
    provedor,
    chaveApi,
    modelo: t("modelo").slice(0, 80) || null,
    ativo: form.get("ativo") === "on" && !!chaveApi,
    nomeAtendente: t("nomeAtendente").slice(0, 60) || "Assistente da Vidas Sul",
    instrucoes: t("instrucoes").slice(0, 8000),
    mensagemTransferencia: t("mensagemTransferencia").slice(0, 1000) || "Vou chamar alguém da nossa equipe. Aguarde um pouquinho. 🙏",
    palavrasHumano: palavrasHumano.length ? palavrasHumano : ["pastor", "atendente", "pessoa", "humano"],
  };
  await db.configuracaoIA.upsert({ where: { igrejaId: s.igrejaId }, create: { igrejaId: s.igrejaId, ...dados }, update: dados });
  revalidatePath("/whatsapp");
  if (form.get("ativo") === "on" && !chaveApi) return { ok: false, erro: "Salvo, mas desligado: cole a chave da API do provedor para ligar." };
  return { ok: true, mensagem: dados.ativo ? "Atendente salvo e ligado." : "Atendente salvo (desligado)." };
}

/** A equipe responde pelo painel: a conversa passa para atendimento humano. */
export async function responderConversa(conversaId: string, _anterior: Resposta | null, form: FormData): Promise<Resposta> {
  const s = await sessaoPastor();
  const texto = String(form.get("texto") ?? "").trim();
  if (!texto) return { ok: false, erro: "Escreva a mensagem." };
  const [conversa, config] = await Promise.all([
    db.conversa.findFirst({ where: { id: conversaId, igrejaId: s.igrejaId } }),
    db.configuracaoWhatsApp.findUnique({ where: { igrejaId: s.igrejaId } }),
  ]);
  if (!conversa) return { ok: false, erro: "Conversa não encontrada." };
  if (!config?.conectado) return { ok: false, erro: "Conecte o WhatsApp primeiro." };
  try {
    await remetenteEvolution(conexaoDaInstancia(config.instancia)).enviar(paraWhatsApp(conversa.telefone), texto);
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
  await db.$transaction([
    db.mensagemConversa.create({ data: { conversaId, autor: "equipe", texto } }),
    db.conversa.update({ where: { id: conversaId }, data: { modo: "humano", naoLida: false, atualizadaEm: new Date() } }),
  ]);
  revalidatePath("/whatsapp");
  return { ok: true };
}

export async function mudarModoConversa(conversaId: string, modo: "ia" | "humano") {
  const s = await sessaoPastor();
  await db.conversa.updateMany({ where: { id: conversaId, igrejaId: s.igrejaId }, data: { modo, naoLida: false } });
  revalidatePath("/whatsapp");
}

/** Testa a chave e o modelo salvos com uma pergunta simples. */
export async function testarIA(): Promise<Resposta> {
  const s = await sessaoPastor();
  const c = await db.configuracaoIA.findUnique({ where: { igrejaId: s.igrejaId } });
  if (!c?.chaveApi) return { ok: false, erro: "Salve a chave da API primeiro." };
  try {
    const r = await geradorDoProvedor({ ...c, chaveApi: c.chaveApi })(
      "Você é um teste de conexão. Responda em JSON com resposta curta em português e transferir=false.",
      [{ role: "user", content: "Diga olá." }],
    );
    if (!r.resposta) return { ok: false, erro: "O modelo respondeu, mas fora do formato esperado. Tente outro modelo." };
    return { ok: true, mensagem: `Funcionando! Resposta do teste: "${r.resposta}"` };
  } catch (e) {
    return { ok: false, erro: e instanceof ErroIA ? e.message : "Erro inesperado ao testar a IA." };
  }
}
