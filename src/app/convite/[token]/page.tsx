import Link from "next/link";
import { db } from "@/lib/db";
import { FormLider } from "./FormLider";

type Props = { params: Promise<{ token: string }> };

/** Página pública: o líder convidado cria a conta e a célula. */
export default async function ConviteLider({ params }: Props) {
  const { token } = await params;
  const convite = await db.conviteLider.findUnique({ where: { token }, include: { igreja: { select: { nome: true } } } });
  const valido = convite && !convite.usadoEm && convite.expiraEm > new Date();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-5 py-8">
      <header>
        <p className="font-titulo text-[13px] tracking-[2px] text-marca-claro">VIDAS SUL</p>
        <h1 className="mt-2 text-2xl font-bold">{valido ? "Bem-vindo, líder!" : "Convite indisponível"}</h1>
        {valido ? <p className="mt-1 text-sm text-suave">Crie seu acesso para acompanhar sua célula em {convite.igreja.nome}.</p> : null}
      </header>
      {valido ? (
        <FormLider token={token} />
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-[#c9c9c4]">Este link já foi usado ou expirou. Peça um novo link ao pastor.</p>
          <Link href="/entrar" className="text-sm text-marca-claro underline">Já tenho conta: entrar</Link>
        </div>
      )}
    </main>
  );
}
