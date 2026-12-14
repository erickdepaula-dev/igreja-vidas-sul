/** Sobe junto com o servidor Next.js: liga o envio automático de mensagens do WhatsApp. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.DESLIGAR_DESPACHANTE === "1") return;
  const { iniciarDespachante } = await import("./mensagens/despachante.servidor");
  iniciarDespachante();
}
