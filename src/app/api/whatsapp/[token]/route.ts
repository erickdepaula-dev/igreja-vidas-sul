import { db } from "@/lib/db";
import { receberMensagemWhatsApp } from "@/mensagens/receberMensagemWhatsApp";

type Payload = {
  event?: string;
  data?: {
    state?: string;
    key?: { remoteJid?: string; fromMe?: boolean };
    message?: { conversation?: string; extendedTextMessage?: { text?: string } };
  };
};

/** Webhook da Evolution API. O token na URL identifica a igreja e impede chamadas de terceiros. */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const config = await db.configuracaoWhatsApp.findUnique({ where: { webhookToken: token } });
  if (!config) return new Response("não encontrado", { status: 404 });

  let payload: Payload;
  try {
    payload = (await request.json()) as Payload;
  } catch {
    return new Response("json inválido", { status: 400 });
  }
  const evento = (payload.event ?? "").toLowerCase().replace(/_/g, ".");

  if (evento === "connection.update" && payload.data?.state) {
    const conectado = payload.data.state === "open";
    if (conectado !== config.conectado) {
      await db.configuracaoWhatsApp.update({ where: { id: config.id }, data: { conectado } });
    }
    return new Response("ok");
  }

  if (evento === "messages.upsert") {
    const jid = payload.data?.key?.remoteJid ?? "";
    if (!jid || payload.data?.key?.fromMe || !jid.endsWith("@s.whatsapp.net")) return new Response("ignorado");
    const texto = payload.data?.message?.conversation ?? payload.data?.message?.extendedTextMessage?.text ?? "";
    if (texto) await receberMensagemWhatsApp({ de: jid.split("@")[0] ?? "", texto }, { db });
  }
  return new Response("ok");
}
