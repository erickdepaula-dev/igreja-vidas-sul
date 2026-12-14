import Link from "next/link";
import { sair } from "./acoesSessao";

type Props = { subtitulo: string };

/** Cabeçalho das telas logadas: a marca volta ao início; "Sair" encerra a sessão. */
export function Cabecalho({ subtitulo }: Props) {
  return (
    <header className="flex items-center gap-3 border-b border-linha px-5 py-4">
      <Link href="/" className="flex min-h-11 flex-1 flex-col justify-center gap-0.5" aria-label="Voltar ao início">
        <span className="font-titulo text-[13px] tracking-[2px] text-marca-claro">VIDAS SUL</span>
        <span className="text-xs text-suave">{subtitulo}</span>
      </Link>
      <form action={sair}>
        <button type="submit" className="min-h-11 rounded-lg px-3 text-sm font-semibold text-suave">
          Sair
        </button>
      </form>
    </header>
  );
}
