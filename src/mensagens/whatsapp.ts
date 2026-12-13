/** Porta para o provedor de WhatsApp (Evolution API em produção; falso nos testes). */
export interface WhatsAppSender {
  /** `para` em formato internacional só com dígitos, ex.: 5511987654321. */
  enviar(para: string, texto: string): Promise<void>;
}

export const paraWhatsApp = (telefoneComDdd: string) => `55${telefoneComDdd}`;

export function telefoneLegivel(d: string): string {
  const ddd = d.slice(0, 2);
  const resto = d.slice(2);
  const corte = resto.length === 9 ? 5 : 4;
  return `(${ddd}) ${resto.slice(0, corte)}-${resto.slice(corte)}`;
}

export function preencherModelo(texto: string, vars: Record<string, string>): string {
  return texto.replace(/\{(\w+)\}/g, (inteiro, chave: string) => vars[chave] ?? inteiro);
}
