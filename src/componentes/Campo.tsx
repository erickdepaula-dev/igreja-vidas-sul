import type { InputHTMLAttributes } from "react";

type Props = InputHTMLAttributes<HTMLInputElement> & { rotulo: string; dica?: string };

/** Campo de texto com label visível; 48px de altura para toque confortável. */
export function Campo({ rotulo, dica, className, ...input }: Props) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-sm text-[#c9c9c4]">
      {rotulo}
      <input
        {...input}
        className={`h-12 min-w-0 rounded-[10px] border border-borda bg-cartao px-3.5 text-base text-texto placeholder:text-[#6b6b66] ${className ?? ""}`}
      />
      {dica ? <span className="text-xs text-suave">{dica}</span> : null}
    </label>
  );
}
