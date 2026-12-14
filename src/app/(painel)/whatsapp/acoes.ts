"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { pode } from "@/acesso/pode";
import type { ChaveModelo } from "@/generated/prisma/enums";
import {
  criarInstancia, definirWebhook, desconectar, ErroEvolution, estado, numeroConectado, qrCode, remetenteEvolution,
  type ConexaoEvolution,
} from "@/integracoes/evolution";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { normalizarTelefone } from "@/visitantes/cadastrarVisitante";
import { MODELOS_PADRAO } from "@/mensagens/modelosPadrao";
import { paraWhatsApp } from "@/mensagens/whatsapp";

export type Resposta = { ok: true; mensagem?: string } | { ok: false; erro: string };
export type StatusWhatsApp = { status: "sem_config" | "desconectado" | "conectando" | "conectado"; qr: string | null; numero: string | null; erro?: string };

async function sessaoPastor() {
  const s = await exigirSessao();
  if (!pode(s.ator, "dashboard:ver")) throw new Error("Só o pastor acessa a configuração do WhatsApp.");
  return s;
}

const conexao = (c: { evolutionUrl: string; evolutionChave: string; instancia: string }): ConexaoEvolution => ({
  url: c.evolutionUrl, chave: c.evolutionChave, instancia: c.instancia,
});

const urlWebhook = (token: string) => `${(process.env.BETTER_AUTH_URL ?? "").replace(/\/+$/, "")}/api/whatsapp/${token}`;
const mensagemDeErro = (e: unknown) => (e instanceof ErroEvolution ? e.message : "Erro inesperado. Tente de novo.");

export async function salvarServidor(_anterior: Resposta | null, form: FormData): Promise<Resposta> {
  const s = await sessaoPastor();
  const url = String(form.get("url") ?? "").trim().replace(/\/+$/, "");
  const chaveDigitada = String(form.get("chave") ?? "").trim();
  if (!/^https?:\/\/[^\s]+$/.test(url)) return { ok: false, erro: "Endereço inválido. Ex.: https://evolution.seudominio.com" };

  const atual = await db.configuracaoWhatsApp.findUnique({ where: { igrejaId: s.igrejaId } });
  const chave = chaveDigitada || atual?.evolutionChave;
  if (!chave) return { ok: false, erro: "Informe a chave da API." };

  const instancia = atual?.instancia ?? `vidassul-${s.igrejaId.slice(-8)}`;
  try {
    // Testa antes de salvar: só grava o que funciona.
    await estado({ url, chave, instancia });
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
  await db.configuracaoWhatsApp.upsert({
    where: { igrejaId: s.igrejaId },
    create: { igrejaId: s.igrejaId, evolutionUrl: url, evolutionChave: chave, instancia, webhookToken: randomBytes(24).toString("hex") },
    update: { evolutionUrl: url, evolutionChave: chave },
  });
  revalidatePath("/whatsapp");
  return { ok: true, mensagem: "Servidor salvo e respondendo." };
}

/** Consulta o estado; com `conectar`, cria a instância se preciso e devolve o QR Code. */
export async function verificarConexao(conectar: boolean): Promise<StatusWhatsApp> {
  const s = await sessaoPastor();
  const config = await db.configuracaoWhatsApp.findUnique({ where: { igrejaId: s.igrejaId } });
  if (!config) return { status: "sem_config", qr: null, numero: null };
  const c = conexao(config);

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
  if (!config) return { ok: false, erro: "WhatsApp não configurado." };
  try {
    await desconectar(conexao(config));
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
    await remetenteEvolution(conexao(config)).enviar(paraWhatsApp(telefone), "Teste do app Vidas Sul: o WhatsApp está funcionando. ✅");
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
