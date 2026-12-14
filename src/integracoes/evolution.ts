import "server-only";
import QRCode from "qrcode";
import type { WhatsAppSender } from "../mensagens/whatsapp";

export class ErroEvolution extends Error {}

/** Cliente mínimo da Evolution API v2. Endereço e chave ficam no servidor (EVOLUTION_API_URL / EVOLUTION_API_KEY); o pastor só lê o QR Code. */
export type ConexaoEvolution = { url: string; chave: string; instancia: string };

const variavel = (nome: string) => process.env[nome]?.trim().replace(/^["']|["']$/g, "") || undefined;

/** Servidor da Evolution configurado nas variáveis de ambiente? */
export const evolutionConfigurada = () => !!(variavel("EVOLUTION_API_URL") && variavel("EVOLUTION_API_KEY"));

/** Conexão da instância da igreja usando o servidor configurado no ambiente. */
export function conexaoDaInstancia(instancia: string): ConexaoEvolution {
  const url = variavel("EVOLUTION_API_URL");
  const chave = variavel("EVOLUTION_API_KEY");
  if (!url || !chave) throw new ErroEvolution("Servidor do WhatsApp não configurado. Fale com o suporte técnico.");
  return { url, chave, instancia };
}

async function chamar<T>(c: ConexaoEvolution, caminho: string, init: { method: string; json?: unknown } = { method: "GET" }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${c.url.replace(/\/+$/, "")}${caminho}`, {
      method: init.method,
      headers: { apikey: c.chave, "Content-Type": "application/json" },
      body: init.json === undefined ? undefined : JSON.stringify(init.json),
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
  } catch {
    throw new ErroEvolution("Não foi possível falar com o servidor do WhatsApp. Confira o endereço.");
  }
  const texto = await res.text();
  let dados: unknown = null;
  try {
    dados = texto ? JSON.parse(texto) : null;
  } catch {
    dados = { raw: texto };
  }
  if (res.status === 401 || res.status === 403) throw new ErroEvolution("Chave da API recusada. Confira a chave.");
  if (!res.ok) {
    const d = dados as { response?: { message?: unknown }; message?: unknown; error?: unknown } | null;
    const msg = d?.response?.message ?? d?.message ?? d?.error ?? `HTTP ${res.status}`;
    throw new ErroEvolution(`Servidor do WhatsApp: ${Array.isArray(msg) ? msg.join(", ") : String(msg)}`);
  }
  return dados as T;
}

const inst = (c: ConexaoEvolution) => encodeURIComponent(c.instancia);

export type EstadoConexao = "open" | "connecting" | "close" | "inexistente";

export async function estado(c: ConexaoEvolution): Promise<EstadoConexao> {
  try {
    const r = await chamar<{ instance?: { state?: string }; state?: string }>(c, `/instance/connectionState/${inst(c)}`);
    const s = r.instance?.state ?? r.state;
    return s === "open" || s === "connecting" ? s : "close";
  } catch (e) {
    if (e instanceof ErroEvolution && /404|not found|does not exist|não existe/i.test(e.message)) return "inexistente";
    throw e;
  }
}

export async function criarInstancia(c: ConexaoEvolution, webhookUrl: string) {
  await chamar(c, "/instance/create", {
    method: "POST",
    json: { instanceName: c.instancia, integration: "WHATSAPP-BAILEYS", qrcode: true },
  });
  await definirWebhook(c, webhookUrl);
}

export async function definirWebhook(c: ConexaoEvolution, webhookUrl: string) {
  await chamar(c, `/webhook/set/${inst(c)}`, {
    method: "POST",
    json: { webhook: { enabled: true, url: webhookUrl, byEvents: false, base64: false, events: ["MESSAGES_UPSERT", "CONNECTION_UPDATE"] } },
  });
}

/** QR Code como imagem (data URL) para escanear no celular. */
export async function qrCode(c: ConexaoEvolution): Promise<string | null> {
  const r = await chamar<{ base64?: string; code?: string; qrcode?: { base64?: string; code?: string } }>(c, `/instance/connect/${inst(c)}`);
  const base64 = r.base64 ?? r.qrcode?.base64;
  if (base64) return base64.startsWith("data:image/") ? base64 : `data:image/png;base64,${base64}`;
  const code = r.code ?? r.qrcode?.code;
  return code ? QRCode.toDataURL(code, { width: 320, margin: 2 }) : null;
}

export async function numeroConectado(c: ConexaoEvolution): Promise<string | null> {
  try {
    const r = await chamar<Array<{ ownerJid?: string; owner?: string; instance?: { owner?: string } }>>(c, `/instance/fetchInstances?instanceName=${inst(c)}`);
    const i = Array.isArray(r) ? r[0] : undefined;
    const jid = i?.ownerJid ?? i?.owner ?? i?.instance?.owner;
    return jid ? jid.split("@")[0] ?? null : null;
  } catch {
    return null;
  }
}

export async function desconectar(c: ConexaoEvolution) {
  await chamar(c, `/instance/logout/${inst(c)}`, { method: "DELETE" });
}

export function remetenteEvolution(c: ConexaoEvolution): WhatsAppSender {
  return {
    async enviar(para, texto) {
      await chamar(c, `/message/sendText/${inst(c)}`, { method: "POST", json: { number: para, text: texto } });
    },
  };
}
