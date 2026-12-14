"use client";

import { useState } from "react";
import { Campo } from "./Campo";
import { classeCampo } from "./ui";

export type TipoConjuge = "nenhum" | "pessoa" | "nome";

const OPCOES = [
  { valor: "nenhum", rotulo: "Não tem" },
  { valor: "pessoa", rotulo: "Cadastrado" },
  { valor: "nome", rotulo: "Só o nome" },
] as const;

type Props = { tipo: TipoConjuge; conjugeId: string; conjugeNome: string; opcoes: { id: string; nome: string }[]; rotuloPessoa?: string };

/** Cônjuge: ninguém, alguém cadastrado (lista) ou só o nome. Envia conjugeTipo, conjugeId e conjugeNome. */
export function CampoConjuge(p: Props) {
  const [tipo, setTipo] = useState(p.tipo);
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1.5 text-sm text-[#c9c9c4]">Cônjuge</legend>
      <div className="grid grid-cols-3 gap-2">
        {OPCOES.map((o) => (
          <label key={o.valor} className="flex h-11 cursor-pointer items-center justify-center rounded-lg border border-borda text-sm has-[:checked]:border-marca has-[:checked]:bg-marca-fundo has-[:checked]:font-semibold has-[:checked]:text-marca-claro has-[:focus-visible]:outline-2">
            <input type="radio" name="conjugeTipo" value={o.valor} checked={tipo === o.valor} onChange={() => setTipo(o.valor)} className="sr-only" />
            {o.valor === "pessoa" && p.rotuloPessoa ? p.rotuloPessoa : o.rotulo}
          </label>
        ))}
      </div>
      {tipo === "pessoa" ? (
        p.opcoes.length ? (
          <select name="conjugeId" defaultValue={p.conjugeId} aria-label="Cônjuge" required className={classeCampo}>
            <option value="" disabled>Escolha…</option>
            {p.opcoes.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
          </select>
        ) : <p className="text-sm text-suave">Ninguém para escolher. Use “Só o nome”.</p>
      ) : null}
      {tipo === "nome" ? <Campo rotulo="Nome do cônjuge" name="conjugeNome" defaultValue={p.conjugeNome} required autoComplete="off" /> : null}
    </fieldset>
  );
}
