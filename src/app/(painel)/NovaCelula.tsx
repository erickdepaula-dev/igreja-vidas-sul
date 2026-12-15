"use client";

import { useActionState } from "react";
import { Campo } from "@/componentes/Campo";
import { classeBotao, classeCampo, classeCartao } from "@/componentes/ui";
import { novaCelula, type Resposta } from "./acoes";

const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

/** Líder sem célula (criado pela Equipe) cria a dele. */
export function NovaCelula({ nome }: { nome: string }) {
  const [estado, acao, enviando] = useActionState<Resposta, FormData>(novaCelula, null);
  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Olá, {nome.split(" ")[0]}</h1>
        <p className="text-sm text-suave">Você é líder, mas ainda não tem uma célula. Crie a sua para começar a marcar presença e receber visitantes.</p>
      </header>
      <form action={acao} className={`${classeCartao} flex flex-col gap-4 p-4`}>
        <Campo rotulo="Nome da célula" name="nome" required autoComplete="off" placeholder="Ex.: Célula Colinas" />
        <div className="grid grid-cols-2 gap-3">
          <label className="flex min-w-0 flex-col gap-1.5 text-sm text-[#c9c9c4]">
            Dia
            <select name="diaSemana" defaultValue="3" className={classeCampo}>
              {DIAS.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
          </label>
          <Campo rotulo="Horário" name="horario" type="time" defaultValue="20:00" required />
        </div>
        <p className="-mt-1.5 text-xs text-suave">Depois você informa o endereço, que não aparece para ninguém.</p>
        {estado ? <p role="alert" className="animar-surgir text-sm text-erro">{estado.erro}</p> : null}
        <button type="submit" disabled={enviando} className={classeBotao}>{enviando ? "Criando…" : "Criar minha célula"}</button>
      </form>
    </div>
  );
}
