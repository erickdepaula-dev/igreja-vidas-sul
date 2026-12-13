type Props = { subtitulo: string };

export function Cabecalho({ subtitulo }: Props) {
  return (
    <header className="flex items-center gap-3 border-b border-linha px-5 py-4">
      <div className="flex flex-col gap-0.5">
        <span className="font-titulo text-[13px] tracking-[2px] text-marca-claro">VIDAS SUL</span>
        <span className="text-xs text-suave">{subtitulo}</span>
      </div>
    </header>
  );
}
