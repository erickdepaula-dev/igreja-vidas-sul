import { after } from "next/server";
import { geradorDoProvedor, provedorPronto } from "@/integracoes/ia";
import { conexaoDaInstancia, evolutionConfigurada, remetenteEvolution } from "@/integracoes/evolution";
import { db } from "@/lib/db";
import { ESPERA_ANTES_DE_RESPONDER_MS, registrarMensagemRecebida, responderComIA, telefoneDoWhatsApp } from "@/mensagens/atendenteIA";
import { receberMensagemWhatsApp } from "@/mensagens/receberMensagemWhatsApp";

type Payload = {
  event?: string;
  data?: {
    state?: string;
    pushName?: string;
    key?: { remoteJid?: string; remoteJidAlt?: string; fromMe?: boolean };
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
    // Conversas novas chegam com o ID oculto (@lid); o número real vem em remoteJidAlt.
    const chave = payload.data?.key;
    const jid = [chave?.remoteJid, chave?.remoteJidAlt].find((j) => j?.endsWith("@s.whatsapp.net")) ?? "";
    if (!jid || chave?.fromMe) return new Response("ignorado");
    const texto = payload.data?.message?.conversation ?? payload.data?.message?.extendedTextMessage?.text ?? "";
    if (!texto) return new Response("sem texto");
    const de = jid.split("@")[0] ?? "";
    const saida = await receberMensagemWhatsApp({ de, texto }, { db });
    const { conversa, em } = await registrarMensagemRecebida(config.igrejaId, telefoneDoWhatsApp(de), texto, payload.data?.pushName?.trim() || null, db);

    // Quem pediu SAIR não recebe resposta automática. A IA roda depois de responder à Evolution.
    const ia = await db.configuracaoIA.findUnique({ where: { igrejaId: config.igrejaId } });
    if (saida.acao === "nenhuma" && ia?.ativo && provedorPronto(ia) && evolutionConfigurada()) {
      const gerar = geradorDoProvedor(ia);
      const whatsapp = remetenteEvolution(conexaoDaInstancia(config.instancia));
      after(async () => {
        try {
          await new Promise((r) => setTimeout(r, ESPERA_ANTES_DE_RESPONDER_MS));
          await responderComIA(conversa.id, { db, whatsapp, gerar }, em);
        } catch (e) {
          console.error("[ia] atendimento falhou", e);
        }
      });
    }
  }
  return new Response("ok");
}
