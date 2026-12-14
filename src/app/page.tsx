import Link from "next/link";
import { pode } from "@/acesso/pode";
import { Cabecalho } from "@/componentes/Cabecalho";
import { exigirSessao } from "@/lib/servidor";

/** Início: mostra só os atalhos que o papel da pessoa permite. */
export default async function Inicio() {
  const { nome, ator } = await exigirSessao();
  const atalhos = [
    { href: "/dashboard", rotulo: "Dashboard do mês", visivel: pode(ator, "dashboard:ver") },
    { href: "/visitantes/novo", rotulo: "Cadastrar visitante", visivel: pode(ator, "visitante:cadastrar") },
  ].filter((a) => a.visivel);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col">
      <Cabecalho subtitulo={`Olá, ${nome}`} />
      <nav className="flex flex-col gap-3 p-5" aria-label="Atalhos">
        {atalhos.map((a) => (
          <Link key={a.href} href={a.href} className="flex h-14 items-center rounded-xl border border-borda bg-cartao px-4 font-semibold">
            {a.rotulo}
          </Link>
        ))}
        {atalhos.length === 0 ? <p className="text-sm text-suave">As telas do seu perfil ainda estão sendo construídas.</p> : null}
      </nav>
    </main>
  );
}
