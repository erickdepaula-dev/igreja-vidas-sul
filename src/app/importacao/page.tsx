import { redirect } from "next/navigation";
import { pode } from "@/acesso/pode";
import { classeCartao, Pagina } from "@/componentes/ui";
import { exigirSessao } from "@/lib/servidor";
import { Importador } from "./Importador";

export default async function Importacao() {
  const { nome, ator } = await exigirSessao();
  if (!pode(ator, "importacao:executar")) redirect("/");
  return (
    <Pagina subtitulo={`${nome} · Importar membros`}>
      <h1 className="text-2xl font-bold">Importar membros</h1>
      <div className={`${classeCartao} p-4 text-sm leading-relaxed text-[#c9c9c4]`}>
        <p className="font-semibold text-texto">Colunas da planilha (1ª linha):</p>
        <p className="mt-1"><b>Nome</b> e <b>Telefone</b> (obrigatórias), <b>Célula</b>, <b>Nascimento</b> e <b>Membro desde</b> (datas dd/mm/aaaa).</p>
        <p className="mt-2 text-xs text-suave">A célula precisa já estar cadastrada, com o mesmo nome. Telefone já existente é atualizado, sem duplicar. Nada é gravado se houver erro.</p>
      </div>
      <Importador />
    </Pagina>
  );
}
