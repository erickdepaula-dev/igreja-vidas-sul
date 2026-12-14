import { conexaoDaInstancia, evolutionConfigurada, remetenteEvolution } from "../integracoes/evolution";
import { db } from "../lib/db";
import { cicloDeEnvio, novaMemoria, type Memoria } from "./despachante";

const INTERVALO_CICLO_MS = 10_000;
const memorias = new Map<string, Memoria>();
let rodando = false;

/** Roda os ciclos de envio de todas as igrejas com WhatsApp conectado e envios ativos. */
async function tique() {
  if (rodando || !evolutionConfigurada()) return;
  rodando = true;
  try {
    const configs = await db.configuracaoWhatsApp.findMany({ where: { conectado: true, enviosAtivos: true } });
    for (const c of configs) {
      const memoria = memorias.get(c.igrejaId) ?? novaMemoria();
      memorias.set(c.igrejaId, memoria);
      const whatsapp = remetenteEvolution(conexaoDaInstancia(c.instancia));
      await cicloDeEnvio(c.igrejaId, new Date(), { db, whatsapp, memoria });
    }
  } catch (e) {
    console.error("[whatsapp] ciclo falhou", e);
  } finally {
    rodando = false;
  }
}

/** Chamado uma vez quando o servidor sobe (instrumentation.ts). */
export function iniciarDespachante() {
  const g = globalThis as { __despachanteVidasSul?: boolean };
  if (g.__despachanteVidasSul) return;
  g.__despachanteVidasSul = true;
  setInterval(() => void tique(), INTERVALO_CICLO_MS).unref();
  console.log("[whatsapp] despachante de mensagens iniciado");
}
