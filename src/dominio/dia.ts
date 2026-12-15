/**
 * "YYYY-MM-DD" que existe no calendário. O Date do JavaScript aceita 2026-02-31
 * e empurra para 03/03; por isso a data precisa voltar igual depois de convertida.
 */
export function diaValido(dia: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return false;
  const d = new Date(`${dia}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === dia;
}
