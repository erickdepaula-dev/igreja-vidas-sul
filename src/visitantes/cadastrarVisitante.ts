import type { PrismaClient } from "../generated/prisma/client";
import type { Coordenada } from "../dominio/celulaMaisProxima";

export type EnderecoGeocodificado = {
  logradouro: string;
  bairro: string;
  cidade: string;
  coord: Coordenada;
};

/** ViaCEP + Nominatim em produção; falso nos testes. null = não localizado. */
export type Geocodificador = (cep: string, numero: string) => Promise<EnderecoGeocodificado | null>;

export type NovoVisitante = {
  igrejaId: string;
  nome: string;
  telefone: string;
  cep: string;
  numero: string;
  consentimento: boolean;
};

export type ResultadoCadastro =
  | { ok: true; pessoaId: string; novaPessoa: boolean; totalVisitas: number; semLocalizacao: boolean }
  | { ok: false; erro: "consentimento_obrigatorio" | "telefone_invalido" };

/** Só dígitos; aceita DDD + 8/9 dígitos, com ou sem 55 na frente. */
export function normalizarTelefone(bruto: string): string | null {
  let d = bruto.replace(/\D/g, "");
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  return d.length === 10 || d.length === 11 ? d : null;
}

export async function cadastrarVisitante(
  entrada: NovoVisitante,
  registradoPorId: string,
  deps: { db: PrismaClient; geocodificar: Geocodificador },
): Promise<ResultadoCadastro> {
  if (!entrada.consentimento) return { ok: false, erro: "consentimento_obrigatorio" };
  const telefone = normalizarTelefone(entrada.telefone);
  if (!telefone) return { ok: false, erro: "telefone_invalido" };

  const { db } = deps;
  const existente = await db.pessoa.findUnique({
    where: { igrejaId_telefone: { igrejaId: entrada.igrejaId, telefone } },
  });

  let pessoaId: string;
  let semLocalizacao: boolean;
  if (existente) {
    pessoaId = existente.id;
    semLocalizacao = existente.latitude === null;
  } else {
    const endereco = await deps.geocodificar(entrada.cep, entrada.numero);
    const criada = await db.pessoa.create({
      data: {
        igrejaId: entrada.igrejaId,
        nome: entrada.nome.trim(),
        telefone,
        cep: entrada.cep.replace(/\D/g, ""),
        numero: entrada.numero.trim(),
        logradouro: endereco?.logradouro,
        bairro: endereco?.bairro,
        cidade: endereco?.cidade,
        latitude: endereco?.coord.lat,
        longitude: endereco?.coord.lng,
        consentimentoEm: new Date(),
      },
    });
    pessoaId = criada.id;
    semLocalizacao = endereco === null;
  }

  await db.visita.create({ data: { igrejaId: entrada.igrejaId, pessoaId, registradaPorId: registradoPorId } });
  const totalVisitas = await db.visita.count({ where: { pessoaId } });

  return { ok: true, pessoaId, novaPessoa: !existente, totalVisitas, semLocalizacao };
}
