import { redirect } from "next/navigation";
import { pode } from "@/acesso/pode";
import { exigirSessao } from "@/lib/servidor";
import { FormVisitante } from "./FormVisitante";

export default async function PaginaNovoVisitante() {
  const sessao = await exigirSessao();
  if (!pode(sessao.ator, "visitante:cadastrar")) redirect("/");
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <FormVisitante />
    </main>
  );
}
