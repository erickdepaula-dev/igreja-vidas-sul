"use client";

import { useActionState, useState } from "react";
import { Campo } from "@/componentes/Campo";
import { classeBotao } from "@/componentes/ui";
import { enviarCadastro, type EstadoCadastro } from "./acoes";

const inicial: EstadoCadastro = { tipo: "inicial" };
const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export type OpcaoLider = { celulaId: string; lider: string; celula: string; bairro: string | null; diaSemana: number; horario: string };

export function FormCadastro({ lideres, abertoEm }: { lideres: OpcaoLider[]; abertoEm: number }) {
  const [estado, acao, enviando] = useActionState(enviarCadastro, inicial);
  const v = estado.tipo === "erro" ? estado.valores : undefined;
  const [escolhido, setEscolhido] = useState(v?.celulaId ?? "");

  if (estado.tipo === "ok") {
    return (
      <div className="animar-surgir flex flex-col items-center gap-4 py-10 text-center" role="status">
        <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#5bd14a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <path d="m8 12 3 3 5-6" />
        </svg>
        <h2 className="text-2xl font-bold">Cadastro feito, {estado.nome}!</h2>
        <p className="text-[15px] leading-relaxed text-[#c9c9c4]">Você agora faz parte da célula do líder escolhido. Seja bem-vindo(a)! 🙌</p>
      </div>
    );
  }

  return (
    <form action={acao} className="flex flex-col gap-4">
      {/* Armadilhas para robôs: invisível para pessoas */}
      <input type="hidden" name="abertoEm" value={abertoEm} />
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>Site<input type="text" name="site" tabIndex={-1} autoComplete="off" /></label>
      </div>

      <Campo rotulo="Nome completo" name="nome" defaultValue={v?.nome} autoComplete="name" required />
      <Campo rotulo="WhatsApp" name="telefone" defaultValue={v?.telefone} type="tel" inputMode="tel" placeholder="(00) 00000-0000" autoComplete="tel" required />
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="CEP" name="cep" defaultValue={v?.cep} inputMode="numeric" placeholder="00000-000" autoComplete="postal-code" />
        <Campo rotulo="Número" name="numero" defaultValue={v?.numero} inputMode="numeric" />
      </div>
      <Campo rotulo="Data de nascimento" name="nascimento" defaultValue={v?.nascimento} inputMode="numeric" placeholder="dd/mm/aaaa" />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm text-[#c9c9c4]">Quem é o seu líder de célula?</legend>
        {lideres.length === 0 ? <p className="text-sm text-suave">Nenhuma célula cadastrada ainda.</p> : null}
        {lideres.map((l) => (
          <label
            key={l.celulaId}
            className="flex cursor-pointer items-start gap-3 rounded-xl border border-borda bg-cartao p-3.5 has-checked:border-marca has-checked:bg-marca-fundo"
          >
            <input
              type="radio" name="celulaId" value={l.celulaId} required checked={escolhido === l.celulaId}
              onChange={() => setEscolhido(l.celulaId)} className="mt-1 size-[18px] shrink-0 accent-marca"
            />
            <span className="flex flex-col">
              <span className="font-semibold">{l.lider}</span>
              <span className="text-sm text-[#c9c9c4]">{l.celula}{l.bairro ? ` · ${l.bairro}` : ""}</span>
              <span className="text-xs text-suave">{DIAS[l.diaSemana]} às {l.horario}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <label className="flex items-start gap-3 rounded-xl border border-marca-borda bg-marca-fundo p-3.5 text-sm leading-snug text-[#d8eed3]">
        <input type="checkbox" name="aceite" defaultChecked={v?.aceite} required className="mt-0.5 size-[22px] shrink-0 accent-marca" />
        Autorizo a Igreja Vidas Sul a guardar meus dados e a me enviar mensagens pelo WhatsApp. Posso pedir para sair a qualquer momento respondendo SAIR.
      </label>

      {estado.tipo === "erro" ? <p role="alert" className="animar-surgir text-sm text-erro">{estado.mensagem}</p> : null}
      <button type="submit" disabled={enviando || lideres.length === 0} className={classeBotao}>{enviando ? "Enviando…" : "Fazer meu cadastro"}</button>
    </form>
  );
}
