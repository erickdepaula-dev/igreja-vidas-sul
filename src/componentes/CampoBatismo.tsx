"use client";

import { useState } from "react";
import { Campo } from "./Campo";

export type Batizado = "sim" | "nao" | "";

/** Batizado sim/não; a data só aparece no "Sim" e é opcional. Envia `batizado` e `batismo`. */
export function CampoBatismo({ batizado, data, permitirNaoInformado }: { batizado: Batizado; data: string; permitirNaoInformado?: boolean }) {
  const [valor, setValor] = useState<Batizado>(batizado);
  const opcoes: { valor: Batizado; rotulo: string }[] = [
    { valor: "sim", rotulo: "Sim" },
    { valor: "nao", rotulo: "Não" },
    ...(permitirNaoInformado ? [{ valor: "" as const, rotulo: "Não informado" }] : []),
  ];
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1.5 text-sm text-[#c9c9c4]">É batizado?</legend>
      <div className={`grid gap-2 ${opcoes.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
        {opcoes.map((o) => (
          <label key={o.rotulo} className="flex h-11 cursor-pointer items-center justify-center rounded-lg border border-borda text-sm has-[:checked]:border-marca has-[:checked]:bg-marca-fundo has-[:checked]:font-semibold has-[:checked]:text-marca-claro has-[:focus-visible]:outline-2">
            <input type="radio" name="batizado" value={o.valor} checked={valor === o.valor} onChange={() => setValor(o.valor)} required={!permitirNaoInformado} className="sr-only" />
            {o.rotulo}
          </label>
        ))}
      </div>
      {valor === "sim" ? (
        <Campo rotulo="Data do batismo (opcional)" name="batismo" inputMode="numeric" placeholder="dd/mm/aaaa" defaultValue={data} dica="Se não lembrar, pode deixar em branco." />
      ) : null}
    </fieldset>
  );
}
