export const FUSO_IGREJA = "America/Sao_Paulo";
const INICIO_MIN = 9 * 60;
const FIM_MIN = 20 * 60;

type Partes = { ano: number; mes: number; dia: number; minutoDoDia: number };

export function partesNoFuso(instante: Date, fuso: string): Partes {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: fuso, hourCycle: "h23",
    year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
  });
  const p = Object.fromEntries(f.formatToParts(instante).map((x) => [x.type, Number(x.value)]));
  return {
    ano: p.year ?? 0, mes: p.month ?? 0, dia: p.day ?? 0,
    minutoDoDia: (p.hour ?? 0) * 60 + (p.minute ?? 0) + ((p.second ?? 0) > 0 || instante.getUTCMilliseconds() > 0 ? 1 / 60 : 0),
  };
}

/** Instante UTC correspondente a dia/hora local no fuso (ajusta pelo offset real da data). */
export function instanteLocal(ano: number, mes: number, dia: number, hora: number, fuso: string): Date {
  const palpite = new Date(Date.UTC(ano, mes - 1, dia, hora));
  const p = partesNoFuso(palpite, fuso);
  const localComoUtc = Date.UTC(p.ano, p.mes - 1, p.dia, 0, Math.floor(p.minutoDoDia));
  const offsetMs = localComoUtc - palpite.getTime();
  return new Date(palpite.getTime() - offsetMs);
}

/** Primeiro instante >= `alvo` dentro da janela 9h–20h (inclusive) no fuso da igreja. */
export function proximoHorarioEnvio(alvo: Date, fuso: string = FUSO_IGREJA): Date {
  const p = partesNoFuso(alvo, fuso);
  if (p.minutoDoDia >= INICIO_MIN && p.minutoDoDia <= FIM_MIN) return alvo;
  if (p.minutoDoDia < INICIO_MIN) return instanteLocal(p.ano, p.mes, p.dia, 9, fuso);
  const amanha = new Date(Date.UTC(p.ano, p.mes - 1, p.dia + 1));
  return instanteLocal(amanha.getUTCFullYear(), amanha.getUTCMonth() + 1, amanha.getUTCDate(), 9, fuso);
}
