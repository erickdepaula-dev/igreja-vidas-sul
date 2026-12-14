import Link from "next/link";
import { notFound } from "next/navigation";
import { pode } from "@/acesso/pode";
import { dataBr, Pagina } from "@/componentes/ui";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { telefoneLegivel } from "@/mensagens/whatsapp";
import { FormCadastro } from "./FormCadastro";

type Props = { params: Promise<{ id: string; pessoaId: string }> };

/** Líder completa o cadastro de um membro da célula: nascimento, batismo e cônjuge. */
export default async function CadastroMembro({ params }: Props) {
  const { id, pessoaId } = await params;
  const { ator, igrejaId } = await exigirSessao();
  if (!pode(ator, "celula:editar", id)) notFound();

  const pessoa = await db.pessoa.findFirst({
    where: { id: pessoaId, igrejaId, celulas: { some: { celulaId: id } } },
    include: { conjuge: { select: { id: true, nome: true } } },
  });
  if (!pessoa) notFound();
  const opcoes = await db.pessoa.findMany({
    where: { id: { not: pessoaId }, celulas: { some: { celulaId: id } } },
    select: { id: true, nome: true },
    orderBy: { nome: "asc" },
  });
  // Cônjuge vinculado que saiu da célula continua aparecendo como opção.
  if (pessoa.conjuge && !opcoes.some((o) => o.id === pessoa.conjuge?.id)) opcoes.push(pessoa.conjuge);

  const br = (d: Date | null) => (d ? dataBr(d) : "");

  return (
    <Pagina>
      <header className="flex flex-col gap-1">
        <Link href={`/celulas/${id}#membros`} className="text-sm text-suave">‹ Voltar à célula</Link>
        <h1 className="text-2xl font-bold">{pessoa.nome}</h1>
        <p className="text-sm text-suave">
          {telefoneLegivel(pessoa.telefone)}{pessoa.membroDesde ? ` · membro desde ${dataBr(pessoa.membroDesde)}` : ""}
        </p>
      </header>
      {!pessoa.cadastroCompletoEm ? (
        <p className="rounded-xl border border-marca-borda bg-marca-fundo p-3.5 text-sm text-[#d8eed3]">
          Complete o cadastro: data de nascimento (para o parabéns automático) e cônjuge.
        </p>
      ) : null}
      <FormCadastro
        celulaId={id}
        pessoaId={pessoaId}
        nascimento={br(pessoa.dataNascimento)}
        batizado={pessoa.batizado === null ? "" : pessoa.batizado ? "sim" : "nao"}
        batismo={br(pessoa.batismoEm)}
        conjugeTipo={pessoa.conjugeId ? "pessoa" : pessoa.conjugeNome ? "nome" : "nenhum"}
        conjugeId={pessoa.conjugeId ?? ""}
        conjugeNome={pessoa.conjugeNome ?? ""}
        opcoes={opcoes}
      />
    </Pagina>
  );
}
