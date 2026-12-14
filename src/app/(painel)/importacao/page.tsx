import { redirect } from "next/navigation";
import { pode } from "@/acesso/pode";
import { classeCartao, Pagina } from "@/componentes/ui";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { Importador } from "./Importador";

const EXEMPLO = [
  ["Maria da Silva", "(11) 98765-4321", "Colinas", "15/03/1985", "10/01/2020"],
  ["João Souza", "11912345678", "", "", ""],
];

export default async function Importacao() {
  const { ator, igrejaId } = await exigirSessao();
  if (!pode(ator, "importacao:executar")) redirect("/");
  const celulas = await db.celula.findMany({ where: { igrejaId }, orderBy: { nome: "asc" }, select: { nome: true } });

  return (
    <Pagina largura="3xl">
      <h1 className="text-2xl font-bold">Importar membros</h1>

      <div className={`${classeCartao} flex flex-col gap-4 p-4 text-sm leading-relaxed text-[#c9c9c4]`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold text-texto">1. Baixe o modelo e copie seus dados para ele</p>
            <p className="text-xs text-suave">Abra no Excel ou Google Planilhas, cole os dados nas colunas certas e salve como CSV.</p>
          </div>
          <a href="/importacao/modelo" download className="grid h-12 shrink-0 place-items-center rounded-[10px] border border-marca px-4 text-sm font-semibold text-marca">
            Baixar planilha modelo
          </a>
        </div>

        <div className="overflow-x-auto rounded-lg border border-linha">
          <table className="w-full min-w-[560px] text-left text-xs">
            <caption className="sr-only">Exemplo de preenchimento</caption>
            <thead className="bg-fundo/60 text-texto">
              <tr>
                {["Nome *", "Telefone *", "Célula", "Nascimento", "Membro desde"].map((c) => <th key={c} scope="col" className="px-3 py-2 font-semibold">{c}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {EXEMPLO.map((linha) => (
                <tr key={linha[0]}>{linha.map((v, i) => <td key={i} className="px-3 py-2">{v || <span className="text-suave">(vazio)</span>}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>

        <ul className="flex list-disc flex-col gap-1 pl-5 text-xs">
          <li><b>Nome</b> e <b>Telefone</b> são obrigatórios. Telefone com DDD, com ou sem parênteses e traço.</li>
          <li>Datas no formato <b>dd/mm/aaaa</b>. Pode deixar em branco o que não souber.</li>
          <li>Não mude os nomes das colunas da primeira linha.</li>
          <li>
            <b>Célula</b> precisa ser escrita igual a uma já cadastrada
            {celulas.length ? <>: {celulas.map((c, i) => <span key={c.nome}>{i ? ", " : ""}<b className="text-texto">{c.nome}</b></span>)}.</> : <>. Ainda não há células: deixe a coluna vazia ou crie as células antes.</>}
          </li>
          <li>Telefone já existente é atualizado, sem duplicar. Se houver erro em alguma linha, nada é gravado.</li>
        </ul>
      </div>

      <p className="-mb-3 font-semibold">2. Envie a planilha preenchida</p>
      <Importador />
    </Pagina>
  );
}
