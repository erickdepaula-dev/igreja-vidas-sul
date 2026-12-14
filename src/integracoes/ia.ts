import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { ProvedorIA } from "../generated/prisma/enums";
import type { GeradorDeResposta, RespostaIA, TurnoIA } from "../mensagens/atendenteIA";

/** Provedores que o pastor pode escolher na aba WhatsApp → Atendente IA. */
export const PROVEDORES: Record<ProvedorIA, { nome: string; modeloPadrao: string; modelos: string[]; ondePegarChave: string }> = {
  anthropic: {
    nome: "Anthropic (Claude)",
    modeloPadrao: "claude-opus-5-5",
    modelos: ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"],
    ondePegarChave: "console.anthropic.com → API Keys",
  },
  deepseek: {
    nome: "DeepSeek",
    modeloPadrao: "deepseek-chat",
    modelos: ["deepseek-chat", "deepseek-reasoner"],
    ondePegarChave: "platform.deepseek.com → API Keys",
  },
};

export type ConfigProvedor = { provedor: ProvedorIA; chaveApi: string | null; modelo: string | null };

export const provedorPronto = (c: ConfigProvedor | null | undefined): c is ConfigProvedor & { chaveApi: string } => !!c?.chaveApi?.trim();

export class ErroIA extends Error {}

const SCHEMA = {
  type: "object",
  properties: {
    resposta: { type: "string", description: "Mensagem para enviar no WhatsApp." },
    transferir: { type: "boolean", description: "true quando a conversa precisa de uma pessoa da equipe." },
  },
  required: ["resposta", "transferir"],
  additionalProperties: false,
};

function lerJson(texto: string): RespostaIA {
  try {
    const d = JSON.parse(texto.replace(/^```(?:json)?\s*|\s*```$/g, "")) as Partial<RespostaIA>;
    return { resposta: String(d.resposta ?? "").trim(), transferir: d.transferir === true };
  } catch {
    return { resposta: "", transferir: true };
  }
}

async function viaAnthropic(chave: string, modelo: string, sistema: string, historico: TurnoIA[]): Promise<RespostaIA> {
  const cliente = new Anthropic({ apiKey: chave, maxRetries: 1, timeout: 60_000 });
  try {
    const r = await cliente.beta.messages.create({
      model: modelo,
      max_tokens: 2000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: [{ type: "text", text: sistema, cache_control: { type: "ephemeral" } }],
      messages: historico,
    });
    if (r.stop_reason === "refusal") return { resposta: "", transferir: true };
    return lerJson(r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(""));
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new ErroIA("Chave da Anthropic recusada. Confira a chave.");
    if (e instanceof Anthropic.NotFoundError) throw new ErroIA(`Modelo "${modelo}" não encontrado na Anthropic.`);
    if (e instanceof Anthropic.RateLimitError) throw new ErroIA("Limite de uso da Anthropic atingido. Tente mais tarde.");
    if (e instanceof Anthropic.APIError) throw new ErroIA(`Anthropic: ${e.message}`);
    throw new ErroIA("Não foi possível falar com a Anthropic.");
  }
}

async function viaDeepSeek(chave: string, modelo: string, sistema: string, historico: TurnoIA[]): Promise<RespostaIA> {
  let res: Response;
  try {
    res = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: modelo,
        max_tokens: 2000,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: `${sistema}\n\nResponda SOMENTE em JSON: {"resposta": "texto", "transferir": true|false}` },
          ...historico,
        ],
      }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw new ErroIA("Não foi possível falar com a DeepSeek.");
  }
  if (res.status === 401) throw new ErroIA("Chave da DeepSeek recusada. Confira a chave.");
  if (res.status === 402) throw new ErroIA("Conta da DeepSeek sem saldo.");
  if (!res.ok) throw new ErroIA(`DeepSeek: HTTP ${res.status}`);
  const dados = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return lerJson(dados.choices?.[0]?.message?.content ?? "");
}

/** Gerador de respostas para a configuração salva pelo pastor. */
export function geradorDoProvedor(c: ConfigProvedor & { chaveApi: string }): GeradorDeResposta {
  const modelo = c.modelo?.trim() || PROVEDORES[c.provedor].modeloPadrao;
  return (sistema, historico) =>
    c.provedor === "deepseek" ? viaDeepSeek(c.chaveApi, modelo, sistema, historico) : viaAnthropic(c.chaveApi, modelo, sistema, historico);
}
