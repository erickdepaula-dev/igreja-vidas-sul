import type { Prisma, PrismaClient } from "../generated/prisma/client";
import type { StatusPessoa } from "../generated/prisma/enums";
import { pode, type Ator } from "../acesso/pode";
import { lerData } from "../importacao/importarMembros";
import { normalizarTelefone } from "../visitantes/cadastrarVisitante";
import { camposConjuge, gravarConjuge, lerBatismo, type ConjugeInformado } from "./conjuge";

/** Quantos encontros recentes entram na conta de frequência. */
export const ENCONTROS_FREQUENCIA = 8;

export type Frequencia = { presentes: number; registrados: number; faltasSeguidas: number; ultimaPresenca: Date | null };

/** Frequência a partir dos registros de presença (mais recentes primeiro). Encontro sem registro da pessoa não conta. */
export function calcularFrequencia(registros: { data: Date; presente: boolean }[]): Frequencia {
  const ordenados = [...registros].sort((a, b) => b.data.getTime() - a.data.getTime());
  const recentes = ordenados.slice(0, ENCONTROS_FREQUENCIA);
  let faltasSeguidas = 0;
  for (const r of ordenados) {
    if (r.presente) break;
    faltasSeguidas += 1;
  }
  return {
    presentes: recentes.filter((r) => r.presente).length,
    registrados: recentes.length,
    faltasSeguidas,
    ultimaPresenca: ordenados.find((r) => r.presente)?.data ?? null,
  };
}

export const FILTROS = ["todos", "membros", "visitantes", "sem_celula", "faltosos", "sem_mensagens"] as const;
export type Filtro = (typeof FILTROS)[number];

export type LinhaPessoa = {
  id: string;
  nome: string;
  telefone: string;
  status: StatusPessoa;
  celula: { id: string; nome: string; lider: string } | null;
  frequencia: Frequencia | null;
  saiuDasMensagens: boolean;
  semAceite: boolean;
};

const POR_PAGINA = 50;

/** Lista de membros e visitantes (só o pastor), com busca, filtros e frequência na célula. */
export async function listarPessoas(
  ator: Ator,
  igrejaId: string,
  opcoes: { busca?: string; filtro?: Filtro; celulaId?: string; pagina?: number },
  db: PrismaClient,
): Promise<{ linhas: LinhaPessoa[]; total: number; porPagina: number } | null> {
  if (!pode(ator, "dashboard:ver")) return null;
  const busca = opcoes.busca?.trim();
  const digitos = busca?.replace(/\D/g, "") ?? "";
  const filtro = opcoes.filtro ?? "todos";

  const where: Prisma.PessoaWhereInput = {
    igrejaId,
    ...(busca ? { OR: [{ nome: { contains: busca, mode: "insensitive" } }, ...(digitos.length >= 4 ? [{ telefone: { contains: digitos } }] : [])] } : {}),
    ...(opcoes.celulaId ? { celulas: { some: { celulaId: opcoes.celulaId } } } : {}),
    ...(filtro === "membros" ? { status: "membro" } : {}),
    ...(filtro === "visitantes" ? { status: { not: "membro" } } : {}),
    ...(filtro === "sem_celula" ? { celulas: { none: {} } } : {}),
    ...(filtro === "sem_mensagens" ? { OR: [{ optOutEm: { not: null } }, { consentimentoEm: null }] } : {}),
    ...(filtro === "faltosos" ? { status: "membro", celulas: { some: {} } } : {}),
  };

  const pagina = Math.max(1, opcoes.pagina ?? 1);
  // Faltosos depende da frequência (calculada aqui): busca todos e pagina depois.
  const paginarNoBanco = filtro !== "faltosos";
  const [pessoas, total] = await Promise.all([
    db.pessoa.findMany({
      where,
      orderBy: { nome: "asc" },
      ...(paginarNoBanco ? { skip: (pagina - 1) * POR_PAGINA, take: POR_PAGINA } : {}),
      include: { celulas: { include: { celula: true }, take: 1 } },
    }),
    paginarNoBanco ? db.pessoa.count({ where }) : Promise.resolve(0),
  ]);

  const registros = await db.presenca.findMany({
    where: { pessoaId: { in: pessoas.map((p) => p.id) } },
    select: { pessoaId: true, presente: true, encontro: { select: { data: true, celulaId: true } } },
  });

  let linhas: LinhaPessoa[] = pessoas.map((p) => {
    const c = p.celulas[0]?.celula;
    const meus = registros.filter((r) => r.pessoaId === p.id && (!c || r.encontro.celulaId === c.id));
    return {
      id: p.id, nome: p.nome, telefone: p.telefone, status: p.status,
      celula: c ? { id: c.id, nome: c.nome, lider: c.liderNome } : null,
      frequencia: c ? calcularFrequencia(meus.map((r) => ({ data: r.encontro.data, presente: r.presente }))) : null,
      saiuDasMensagens: p.optOutEm !== null,
      semAceite: p.consentimentoEm === null,
    };
  });

  if (!paginarNoBanco) {
    linhas = linhas.filter((l) => (l.frequencia?.faltasSeguidas ?? 0) >= 2).sort((a, b) => (b.frequencia?.faltasSeguidas ?? 0) - (a.frequencia?.faltasSeguidas ?? 0));
    return { linhas: linhas.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA), total: linhas.length, porPagina: POR_PAGINA };
  }
  return { linhas, total, porPagina: POR_PAGINA };
}

/** Ficha completa de uma pessoa (só o pastor). */
export async function fichaPessoa(ator: Ator, igrejaId: string, pessoaId: string, db: PrismaClient) {
  if (!pode(ator, "dashboard:ver")) return null;
  const pessoa = await db.pessoa.findFirst({
    where: { id: pessoaId, igrejaId },
    include: {
      celulas: { include: { celula: true } },
      conjuge: { select: { id: true, nome: true } },
      visitas: { orderBy: { em: "desc" }, take: 20 },
      envios: { orderBy: { enviadaEm: "desc" }, take: 20 },
      encaminhamento: { include: { celula: true } },
      presencas: { include: { encontro: { include: { celula: true } } }, orderBy: { encontro: { data: "desc" } }, take: 30 },
    },
  });
  if (!pessoa) return null;
  const celula = pessoa.celulas[0]?.celula ?? null;
  const daCelula = pessoa.presencas.filter((p) => !celula || p.encontro.celulaId === celula.id);
  return {
    pessoa,
    celula,
    frequencia: celula ? calcularFrequencia(daCelula.map((p) => ({ data: p.encontro.data, presente: p.presente }))) : null,
    presencas: pessoa.presencas.map((p) => ({ data: p.encontro.data, celula: p.encontro.celula.nome, presente: p.presente })),
  };
}

/** `batizado`/`batismo` e `conjuge` ausentes ficam como estão. Salvar um membro conclui a tarefa "completar cadastro". */
export type EdicaoPessoa = { nome: string; telefone: string; nascimento: string; celulaId: string; status: StatusPessoa; batizado?: string; batismo?: string; conjuge?: ConjugeInformado };

export type ResultadoEdicao = { ok: true } | { ok: false; erro: "sem_permissao" | "dados_invalidos" | "telefone_invalido" | "telefone_em_uso" | "celula_invalida" | "batismo_invalido" | "conjuge_invalido" };

/** O pastor corrige dados, troca a célula (ou tira de célula) e muda o status. */
export async function editarPessoa(ator: Ator, igrejaId: string, pessoaId: string, e: EdicaoPessoa, hoje: string, db: PrismaClient): Promise<ResultadoEdicao> {
  if (!pode(ator, "dashboard:ver")) return { ok: false, erro: "sem_permissao" };
  const nome = e.nome.trim();
  const nascimento = lerData(e.nascimento);
  if (!nome || nascimento === "invalida") return { ok: false, erro: "dados_invalidos" };
  const telefone = normalizarTelefone(e.telefone);
  if (!telefone) return { ok: false, erro: "telefone_invalido" };

  const pessoa = await db.pessoa.findFirst({ where: { id: pessoaId, igrejaId } });
  if (!pessoa) return { ok: false, erro: "dados_invalidos" };
  if (await db.pessoa.findFirst({ where: { igrejaId, telefone, id: { not: pessoaId } }, select: { id: true } })) return { ok: false, erro: "telefone_em_uso" };
  const batismo = e.batizado === undefined ? undefined : lerBatismo(e.batizado, e.batismo ?? "", new Date());
  if (batismo === null) return { ok: false, erro: "batismo_invalido" };
  const conjuge = e.conjuge ? camposConjuge(pessoaId, e.conjuge) : undefined;
  if (conjuge === null || (conjuge?.conjugeId && !(await db.pessoa.findFirst({ where: { id: conjuge.conjugeId, igrejaId }, select: { id: true } })))) return { ok: false, erro: "conjuge_invalido" };
  if (e.celulaId && !(await db.celula.findFirst({ where: { id: e.celulaId, igrejaId }, select: { id: true } }))) return { ok: false, erro: "celula_invalida" };

  const virouMembro = e.status === "membro" && pessoa.status !== "membro";
  await db.$transaction(async (tx) => {
    await tx.pessoa.update({
      where: { id: pessoaId },
      data: {
        nome, telefone, status: e.status, dataNascimento: nascimento, ...batismo,
        ...(e.status === "membro" && !pessoa.cadastroCompletoEm ? { cadastroCompletoEm: new Date() } : {}),
        ...(virouMembro && !pessoa.membroDesde ? { membroDesde: new Date(`${hoje}T00:00:00Z`) } : {}),
      },
    });
    if (conjuge) await gravarConjuge(tx, pessoaId, pessoa.conjugeId, conjuge);
    // Uma célula por pessoa: vazio tira da célula.
    await tx.celulaMembro.deleteMany({ where: { pessoaId, ...(e.celulaId ? { celulaId: { not: e.celulaId } } : {}) } });
    if (e.celulaId) {
      await tx.celulaMembro.upsert({
        where: { celulaId_pessoaId: { celulaId: e.celulaId, pessoaId } },
        create: { celulaId: e.celulaId, pessoaId },
        update: {},
      });
    }
  });
  return { ok: true };
}
