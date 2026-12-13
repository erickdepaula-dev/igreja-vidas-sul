import { FormEntrar } from "./FormEntrar";

export default function PaginaEntrar() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-8 px-5 py-10">
      <div className="flex flex-col items-center gap-2 text-center">
        <span className="font-titulo text-2xl tracking-[3px] text-marca-claro">VIDAS SUL</span>
        <p className="text-sm text-suave">Lugar de graças. Família de fé.</p>
      </div>
      <FormEntrar />
    </main>
  );
}
