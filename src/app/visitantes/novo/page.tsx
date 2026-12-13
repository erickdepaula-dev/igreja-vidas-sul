import { redirect } from "next/navigation";
import { pode } from "@/acesso/pode";
import { Cabecalho } from "@/componentes/Cabecalho";
import { exigirSessao } from "@/lib/servidor";
import { FormVisitante } from "./FormVisitante";

export default async function PaginaNovoVisitante() {
  const sessao = await exigirSessao();
  if (!pode(sessao.ator, "visitante:cadastrar")) redirect("/");
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col">
      <Cabecalho subtitulo={`${sessao.nome} · Cadastro de visitantes`} />
      <FormVisitante />
    </main>
  );
}
