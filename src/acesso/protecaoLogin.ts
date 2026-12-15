/**
 * IP de quem fez a requisição. Na VPS o proxy grava o IP real em x-real-ip e
 * acrescenta no fim do x-forwarded-for; o começo desse cabeçalho o cliente inventa.
 */
export function ipDaRequisicao(h: Headers): string {
  const real = h.get("x-real-ip")?.trim();
  if (real) return real;
  const saltos = (h.get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return saltos.at(-1) ?? "desconhecido";
}

type Config = { falhasPorConta: number; falhasPorIp: number; janelaMs: number };

/**
 * Freio contra adivinhação de senha: conta só tentativas erradas, por conta e por IP.
 * Em memória (um processo na VPS); reiniciar o app zera os contadores.
 */
export function criarProtecaoLogin(config: Config) {
  const porConta = new Map<string, number[]>();
  const porIp = new Map<string, number[]>();
  const conta = (c: string) => c.trim().toLowerCase();
  const recentes = (mapa: Map<string, number[]>, chave: string, agora: number) =>
    (mapa.get(chave) ?? []).filter((t) => agora - t < config.janelaMs);

  return {
    podeTentar(ip: string, identificador: string, agora = Date.now()): boolean {
      return (
        recentes(porConta, conta(identificador), agora).length < config.falhasPorConta &&
        recentes(porIp, ip, agora).length < config.falhasPorIp
      );
    },
    registrarFalha(ip: string, identificador: string, agora = Date.now()): void {
      porConta.set(conta(identificador), [...recentes(porConta, conta(identificador), agora), agora]);
      porIp.set(ip, [...recentes(porIp, ip, agora), agora]);
      if (porConta.size + porIp.size > 20_000) {
        for (const mapa of [porConta, porIp]) {
          for (const [k] of mapa) if (recentes(mapa, k, agora).length === 0) mapa.delete(k);
        }
      }
    },
    registrarSucesso(identificador: string): void {
      porConta.delete(conta(identificador));
    },
  };
}
