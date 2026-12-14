"use client";

import { useActionState, useState } from "react";
import { Campo } from "@/componentes/Campo";
import { classeBotao, classeCampo, classeCartao } from "@/componentes/ui";
import { salvarCadastro, type Resposta } from "./acoes";

type Props = {
  celulaId: string;
  pessoaId: string;
  nascimento: string;
  batismo: string;
  conjugeTipo: "nenhum" | "pessoa" | "nome";
  conjugeId: string;
  conjugeNome: string;
  opcoes: { id: string; nome: string }[];
};

const OPCOES = [
  { valor: "nenhum", rotulo: "Não tem" },
  { valor: "pessoa", rotulo: "É da célula" },
  { valor: "nome", rotulo: "Só o nome" },
] as const;

export function FormCadastro(p: Props) {
  const [estado, acao, enviando] = useActionState<Resposta, FormData>(salvarCadastro.bind(null, p.celulaId, p.pessoaId), null);
  const [tipo, setTipo] = useState(p.conjugeTipo);
  return (
    <form action={acao} className={`${classeCartao} flex flex-col gap-5 p-4`}>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Nascimento" name="nascimento" inputMode="numeric" placeholder="dd/mm/aaaa" defaultValue={p.nascimento} required />
        <Campo rotulo="Batismo (opcional)" name="batismo" inputMode="numeric" placeholder="dd/mm/aaaa" defaultValue={p.batismo} />
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1.5 text-sm text-[#c9c9c4]">Cônjuge</legend>
        <div className="grid grid-cols-3 gap-2">
          {OPCOES.map((o) => (
            <label key={o.valor} className="flex h-11 cursor-pointer items-center justify-center rounded-lg border border-borda text-sm has-[:checked]:border-marca has-[:checked]:bg-marca-fundo has-[:checked]:font-semibold has-[:checked]:text-marca-claro has-[:focus-visible]:outline-2">
              <input type="radio" name="conjugeTipo" value={o.valor} checked={tipo === o.valor} onChange={() => setTipo(o.valor)} className="sr-only" />
              {o.rotulo}
            </label>
          ))}
        </div>
        {tipo === "pessoa" ? (
          p.opcoes.length ? (
            <select name="conjugeId" defaultValue={p.conjugeId} aria-label="Cônjuge" required className={classeCampo}>
              <option value="" disabled>Escolha…</option>
              {p.opcoes.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
            </select>
          ) : <p className="text-sm text-suave">Não há outros membros na célula. Use “Só o nome”.</p>
        ) : null}
        {tipo === "nome" ? <Campo rotulo="Nome do cônjuge" name="conjugeNome" defaultValue={p.conjugeNome} required autoComplete="off" /> : null}
      </fieldset>

      {estado ? <p role="alert" className="text-sm text-erro">{estado.erro}</p> : null}
      <button type="submit" disabled={enviando} className={classeBotao}>{enviando ? "Salvando…" : "Salvar cadastro"}</button>
    </form>
  );
}
