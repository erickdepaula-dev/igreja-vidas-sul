/**
 * Limite simples em memória por chave (ex.: IP): no máximo `maximo` tentativas por janela.
 * Basta para um único processo (VPS); reiniciar o app zera os contadores.
 */
export function criarLimite(maximo: number, janelaMs: number) {
  const tentativas = new Map<string, number[]>();
  return {
    /** Registra a tentativa e diz se ela está dentro do limite. */
    permitir(chave: string, agora = Date.now()): boolean {
      const recentes = (tentativas.get(chave) ?? []).filter((t) => agora - t < janelaMs);
      if (recentes.length >= maximo) {
        tentativas.set(chave, recentes);
        return false;
      }
      recentes.push(agora);
      tentativas.set(chave, recentes);
      if (tentativas.size > 10_000) {
        for (const [k, v] of tentativas) if (v.every((t) => agora - t >= janelaMs)) tentativas.delete(k);
      }
      return true;
    },
  };
}
