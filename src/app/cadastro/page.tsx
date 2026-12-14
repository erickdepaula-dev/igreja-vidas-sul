import type { Metadata } from "next";
import { db } from "@/lib/db";
import { lideresParaEscolha } from "@/publico/cadastroMembro";
import { FormCadastro } from "./FormCadastro";

export const metadata: Metadata = { title: "Cadastro de membros · Vidas Sul", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Momento em que a página foi aberta (armadilha de tempo contra robôs). */
const carimbo = () => Date.now();

/** Página pública (link enviado no grupo): o membro se cadastra e escolhe o líder de célula. */
export default async function Cadastro() {
  const igreja = await db.igreja.findFirst({ select: { id: true, nome: true } });
  const lideres = igreja ? await lideresParaEscolha(igreja.id, db) : [];

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-5 py-8">
      <header>
        <p className="font-titulo text-[13px] tracking-[2px] text-marca-claro">VIDAS SUL</p>
        <h1 className="mt-2 text-2xl font-bold">Cadastro de membros</h1>
        <p className="mt-1 text-sm text-suave">Preencha seus dados e escolha o seu líder de célula{igreja ? ` na ${igreja.nome}` : ""}.</p>
      </header>
      <FormCadastro lideres={lideres} abertoEm={carimbo()} />
      <p className="text-center text-xs text-suave">Seus dados são usados só pela igreja e nunca são compartilhados.</p>
    </main>
  );
}
