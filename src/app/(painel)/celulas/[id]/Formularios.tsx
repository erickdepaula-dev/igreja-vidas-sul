"use client";

import { useActionState, useState } from "react";
import { Campo } from "@/componentes/Campo";
import { classeBotao, classeCampo, classeCartao } from "@/componentes/ui";
import { novoMembro, salvarLocalEHorario, salvarPresenca, visitanteNaReuniao, type Estado } from "./acoes";

const inicial: Estado = { tipo: "inicial" };
const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

function Retorno({ estado }: { estado: Estado }) {
  if (estado.tipo === "erro") return <p role="alert" className="animar-surgir text-sm text-erro">{estado.mensagem}</p>;
  if (estado.tipo === "ok") return <p role="status" className="animar-surgir text-sm text-marca-claro">{estado.mensagem}</p>;
  return null;
}

export type PessoaPresenca = { id: string; nome: string; visitante: boolean };

export function FormPresenca(props: { celulaId: string; data: string; hoje: string; pessoas: PessoaPresenca[]; marcados: string[]; jaRegistrado: boolean }) {
  const [estado, acao, enviando] = useActionState(salvarPresenca.bind(null, props.celulaId), inicial);
  const [marcados, setMarcados] = useState(() => new Set(props.marcados));
  const alternar = (id: string) => setMarcados((m) => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <form action={acao} className={`${classeCartao} flex flex-col`}>
      <div className="flex items-end gap-3 border-b border-linha p-4">
        <label className="flex flex-1 flex-col gap-1.5 text-sm text-[#c9c9c4]">
          Data do encontro
          <input
            type="date" name="data" defaultValue={props.data} max={props.hoje} className={classeCampo}
            onChange={(e) => { if (e.target.value) window.location.search = `?data=${e.target.value}`; }}
          />
        </label>
        <p className="pb-3 text-sm tabular-nums text-suave">{marcados.size}/{props.pessoas.length}</p>
      </div>
      {props.jaRegistrado ? <p className="px-4 pt-3 text-xs text-suave">Presença deste dia já registrada. Salvar de novo substitui.</p> : null}
      {props.pessoas.length === 0 ? (
        <p className="p-4 text-sm text-suave">Nenhum membro na célula ainda. Cadastre abaixo.</p>
      ) : (
        <ul className="divide-y divide-linha">
          {props.pessoas.map((p) => (
            <li key={p.id}>
              <label className="flex min-h-14 cursor-pointer items-center gap-3 px-4">
                <input type="checkbox" name="presente" value={p.id} checked={marcados.has(p.id)} onChange={() => alternar(p.id)} className="size-[22px] shrink-0 accent-marca" />
                <span className="flex-1 text-sm">{p.nome}</span>
                {p.visitante ? <span className="rounded-full bg-marca-fundo px-2 py-0.5 text-xs text-marca-claro">visitante</span> : null}
              </label>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-3 border-t border-linha p-4">
        <Retorno estado={estado} />
        <button type="submit" disabled={enviando || props.pessoas.length === 0} className={classeBotao}>
          {enviando ? "Salvando…" : "Salvar presença"}
        </button>
      </div>
    </form>
  );
}

export function FormMembro({ celulaId }: { celulaId: string }) {
  const [estado, acao, enviando] = useActionState(novoMembro.bind(null, celulaId), inicial);
  return (
    <form action={acao} key={estado.tipo === "ok" ? estado.rodada : 0} className={`${classeCartao} flex flex-col gap-4 p-4`}>
      <Campo rotulo="Nome completo" name="nome" required autoComplete="off" />
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="WhatsApp" name="telefone" type="tel" inputMode="tel" placeholder="(00) 00000-0000" required />
        <Campo rotulo="Nascimento" name="nascimento" inputMode="numeric" placeholder="dd/mm/aaaa" />
      </div>
      <label className="flex items-start gap-3 rounded-xl border border-marca-borda bg-marca-fundo p-3.5 text-sm leading-snug text-[#d8eed3]">
        <input type="checkbox" name="consentimento" defaultChecked className="mt-0.5 size-[22px] shrink-0 accent-marca" />
        A pessoa autorizou receber mensagens da igreja no WhatsApp.
      </label>
      <Retorno estado={estado} />
      <button type="submit" disabled={enviando} className={classeBotao}>{enviando ? "Salvando…" : "Cadastrar membro"}</button>
    </form>
  );
}

export function FormLocal(props: { celulaId: string; diaSemana: number; horario: string; cep: string; numero: string }) {
  const [estado, acao, enviando] = useActionState(salvarLocalEHorario.bind(null, props.celulaId), inicial);
  return (
    <form action={acao} className={`${classeCartao} flex flex-col gap-4 p-4`}>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex min-w-0 flex-col gap-1.5 text-sm text-[#c9c9c4]">
          Dia
          <select name="diaSemana" defaultValue={props.diaSemana} className={classeCampo}>
            {DIAS.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select>
        </label>
        <Campo rotulo="Horário" name="horario" type="time" defaultValue={props.horario} required />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="CEP" name="cep" inputMode="numeric" placeholder="00000-000" defaultValue={props.cep} />
        <Campo rotulo="Número" name="numero" inputMode="numeric" defaultValue={props.numero} />
      </div>
      <p className="-mt-1.5 text-xs text-suave">O endereço não aparece para ninguém: serve só para indicar a célula mais próxima aos visitantes.</p>
      <Retorno estado={estado} />
      <button type="submit" disabled={enviando} className={classeBotao}>{enviando ? "Salvando…" : "Salvar"}</button>
    </form>
  );
}

/** Visitante que apareceu na reunião: cadastra e já marca presença no encontro do dia. */
export function VisitanteNaReuniao({ celulaId, data }: { celulaId: string; data: string }) {
  const [estado, acao, enviando] = useActionState(visitanteNaReuniao.bind(null, celulaId, data), inicial);
  const dataBr = data.split("-").reverse().join("/");
  return (
    <details className="group" open={estado.tipo === "erro" || undefined}>
      <summary className="flex h-12 cursor-pointer list-none items-center justify-center rounded-xl border border-dashed border-borda text-sm font-semibold text-marca-claro">
        + Visitante que veio na reunião
      </summary>
      <form action={acao} key={estado.tipo === "ok" ? estado.rodada : 0} className={`${classeCartao} mt-3 flex flex-col gap-4 p-4`}>
        <p className="text-sm text-[#c9c9c4]">Fica com presença no encontro de <b>{dataBr}</b> e passa a ser acompanhado pela sua célula.</p>
        <Campo rotulo="Nome completo" name="nome" required autoComplete="off" />
        <Campo rotulo="WhatsApp" name="telefone" type="tel" inputMode="tel" placeholder="(00) 00000-0000" required />
        <label className="flex items-start gap-3 rounded-xl border border-marca-borda bg-marca-fundo p-3.5 text-sm leading-snug text-[#d8eed3]">
          <input type="checkbox" name="consentimento" defaultChecked className="mt-0.5 size-[22px] shrink-0 accent-marca" />
          A pessoa autorizou receber mensagens da igreja no WhatsApp.
        </label>
        <Retorno estado={estado} />
        <button type="submit" disabled={enviando} className={classeBotao}>{enviando ? "Salvando…" : "Adicionar visitante"}</button>
      </form>
    </details>
  );
}
