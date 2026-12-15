"use client";

import { useActionState } from "react";
import { Campo } from "@/componentes/Campo";
import { classeBotao, classeCartao } from "@/componentes/ui";
import { salvarLancamento, type EstadoLancamento } from "./acoes";

const inicial: EstadoLancamento = { tipo: "inicial" };
const TIPOS = [
  { valor: "dizimo", rotulo: "Dízimo" },
  { valor: "oferta", rotulo: "Oferta" },
  { valor: "despesa", rotulo: "Despesa" },
];

export function FormLancamento({ hoje }: { hoje: string }) {
  const [estado, acao, enviando] = useActionState(salvarLancamento, inicial);
  return (
    <form action={acao} key={estado.tipo === "ok" ? estado.rodada : 0} className={`${classeCartao} flex flex-col gap-4 p-4`}>
      <fieldset className="grid grid-cols-3 gap-2">
        <legend className="mb-1.5 text-sm text-[#c9c9c4]">Tipo</legend>
        {TIPOS.map((t, i) => (
          <label key={t.valor} className="flex h-11 cursor-pointer items-center justify-center rounded-lg border border-borda text-sm font-semibold has-checked:border-marca has-checked:bg-marca-fundo has-checked:text-marca-claro">
            <input type="radio" name="tipo" value={t.valor} defaultChecked={i === 0} className="sr-only" />
            {t.rotulo}
          </label>
        ))}
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Valor (R$)" name="valor" inputMode="decimal" placeholder="0,00" required />
        <Campo rotulo="Data" name="data" type="date" defaultValue={hoje} required />
      </div>
      <Campo rotulo="Categoria (opcional)" name="categoria" placeholder="Ex.: Aluguel, Culto de domingo" />
      <Campo rotulo="Descrição (opcional)" name="descricao" />
      {estado.tipo === "erro" ? <p role="alert" className="animar-surgir text-sm text-erro">{estado.mensagem}</p> : null}
      {estado.tipo === "ok" ? <p role="status" className="animar-surgir text-sm text-marca-claro">Lançamento salvo.</p> : null}
      <button type="submit" disabled={enviando} className={classeBotao}>{enviando ? "Salvando…" : "Lançar"}</button>
    </form>
  );
}
