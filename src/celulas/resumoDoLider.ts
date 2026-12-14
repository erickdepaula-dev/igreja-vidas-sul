import type { PrismaClient } from "../generated/prisma/client";
import { FUSO_IGREJA, partesNoFuso } from "../dominio/janelaDeEnvio";
import { aniversariantesDoMes, type Aniversariante } from "../mensagens/aniversarios";
import { PRAZO_RETORNO_HORAS } from "./alertaSemRetorno";
import { cadastrosPendentes } from "./completarCadastro";
import { alertasDeFalta, type AlertaFalta } from "./presenca";
import { visitantesEncaminhados } from "./visitantesEncaminhados";

export type VisitanteNovo = { pessoaId: string; nome: string; telefone: string; horasRestantes: number };

export type ResumoCelula = {
  id: string;
  nome: string;
  diaSemana: number;
  horario: string;
  semEndereco: boolean;
  membros: number;
  /** "YYYY-MM-DD" do próximo encontro (hoje, se ainda não passou do horário). */
  proximoEncontro: string;
  /** Data do último encontro que já aconteceu e ainda não teve presença lançada. */
  presencaPendente: string | null;
  /** Visitantes encaminhados com status "novo": o líder ainda não deu retorno. */
  visitantesNovos: VisitanteNovo[];
  emAcompanhamento: number;
  faltas: AlertaFalta[];
  semAceite: number;
  /** Membros com o cadastro (nascimento, cônjuge) por completar. */
  cadastrosPendentes: { id: string; nome: string }[];
  aniversariantes: Aniversariante[];
};

const dia = (d: Date) => d.toISOString().slice(0, 10);
const somarDias = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return dia(d);
};
const diaDaSemana = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
const minutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Último dia (hoje ou antes) que cai no dia da semana da célula. */
export function ultimoEncontro(hoje: string, diaSemana: number): string {
  return somarDias(hoje, -((diaDaSemana(hoje) - diaSemana + 7) % 7));
}

/** Tudo o que o líder precisa ver ao entrar, por célula que lidera. */
export async function resumoDoLider(igrejaId: string, celulaIds: readonly string[], agora: Date, db: PrismaClient): Promise<ResumoCelula[]> {
  if (celulaIds.length === 0) return [];
  const p = partesNoFuso(agora, FUSO_IGREJA);
  const hoje = `${p.ano}-${String(p.mes).padStart(2, "0")}-${String(p.dia).padStart(2, "0")}`;

  const celulas = await db.celula.findMany({
    where: { id: { in: [...celulaIds] }, igrejaId },
    include: { membros: { include: { pessoa: { select: { consentimentoEm: true, optOutEm: true } } } } },
    orderBy: { nome: "asc" },
  });

  return Promise.all(celulas.map(async (c) => {
    const ultimo = ultimoEncontro(hoje, c.diaSemana);
    // O encontro de hoje só "aconteceu" depois do horário da célula.
    const jaAconteceu = ultimo < hoje || p.minutoDoDia >= minutos(c.horario);
    const ultimoRealizado = jaAconteceu ? ultimo : somarDias(ultimo, -7);
    const proximoEncontro = ultimo === hoje && !jaAconteceu ? hoje : somarDias(ultimo, 7);

    const [visitantes, faltas, aniversariantes, lancado, pendentes] = await Promise.all([
      visitantesEncaminhados(c.id, db),
      alertasDeFalta({ celulaId: c.id }, db),
      aniversariantesDoMes(igrejaId, { mes: hoje.slice(0, 7), celulaId: c.id }, db),
      db.encontro.findUnique({ where: { celulaId_data: { celulaId: c.id, data: new Date(`${ultimoRealizado}T00:00:00Z`) } }, select: { id: true } }),
      cadastrosPendentes(c.id, db),
    ]);

    return {
      id: c.id,
      nome: c.nome,
      diaSemana: c.diaSemana,
      horario: c.horario,
      semEndereco: !c.cep,
      membros: c.membros.length,
      proximoEncontro,
      presencaPendente: c.membros.length > 0 && !lancado ? ultimoRealizado : null,
      visitantesNovos: visitantes
        .filter((v) => v.status === "novo")
        .map((v) => ({
          pessoaId: v.pessoaId, nome: v.nome, telefone: v.telefone,
          horasRestantes: PRAZO_RETORNO_HORAS - Math.floor((agora.getTime() - v.encaminhadoEm.getTime()) / 3_600_000),
        }))
        .sort((a, b) => a.horasRestantes - b.horasRestantes),
      emAcompanhamento: visitantes.filter((v) => v.status !== "membro").length,
      faltas,
      semAceite: c.membros.filter((m) => !m.pessoa.consentimentoEm && !m.pessoa.optOutEm).length,
      aniversariantes,
      cadastrosPendentes: pendentes,
    };
  }));
}
