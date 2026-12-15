"use client";

import { useActionState, useState } from "react";
import { Campo } from "@/componentes/Campo";
import { salvarVisitante, type EstadoVisitante } from "./acoes";

const inicial: EstadoVisitante = { tipo: "inicial" };

export function FormVisitante() {
  const [estado, acao, enviando] = useActionState(salvarVisitante, inicial);
  // Chave nova a cada "Cadastrar outro" para limpar o formulário.
  const [rodada, setRodada] = useState(0);
  const [mostrarSucesso, setMostrarSucesso] = useState(true);

  if (estado.tipo === "ok" && mostrarSucesso) {
    return (
      <div className="animar-surgir flex flex-1 flex-col items-center justify-center gap-4 px-6 py-8 text-center" role="status">
        <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#5bd14a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <path d="m8 12 3 3 5-6" />
        </svg>
        <h1 className="text-2xl font-bold">{estado.jaVeio ? "Nova visita registrada" : "Visitante cadastrado"}</h1>
        <p className="text-[15px] leading-relaxed text-[#c9c9c4]">
          {estado.nome} receberá a mensagem de boas-vindas em até 24 horas.
          {estado.semLocalizacao ? " Não localizamos o endereço; o pastor vai indicar a célula." : " Se houver uma célula a até 3 km, o líder dela será avisado."}
        </p>
        <button
          type="button"
          onClick={() => { setRodada((n) => n + 1); setMostrarSucesso(false); }}
          className="mt-2 h-[52px] w-full max-w-sm rounded-xl border border-marca text-base font-semibold text-marca"
        >
          Cadastrar outro
        </button>
      </div>
    );
  }

  const v = estado.tipo === "erro" ? estado.valores : undefined;

  return (
    <form
      key={rodada}
      action={(dados) => { setMostrarSucesso(true); acao(dados); }}
      className="flex flex-1 flex-col gap-4 px-5 py-6"
    >
      <h1 className="text-2xl font-bold">Novo visitante</h1>
      <Campo rotulo="Nome completo" name="nome" defaultValue={v?.nome} autoComplete="off" placeholder="Ex.: Maria Souza" required />
      <Campo rotulo="WhatsApp" name="telefone" defaultValue={v?.telefone} type="tel" inputMode="tel" placeholder="(00) 00000-0000" required />
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="CEP" name="cep" defaultValue={v?.cep} inputMode="numeric" placeholder="00000-000" required />
        <Campo rotulo="Número" name="numero" defaultValue={v?.numero} inputMode="numeric" placeholder="123" />
      </div>
      <p className="-mt-1.5 text-xs text-suave">Rua e bairro são preenchidos pelo CEP.</p>
      <label className="flex items-start gap-3 rounded-xl border border-marca-borda bg-marca-fundo p-3.5 text-sm leading-snug text-[#d8eed3]">
        <input type="checkbox" name="consentimento" defaultChecked={v?.consentimento} className="mt-0.5 size-[22px] shrink-0 accent-marca" />
        O visitante autorizou receber mensagem no WhatsApp e ter o contato enviado ao líder de célula mais próximo.
      </label>
      {estado.tipo === "erro" ? <p role="alert" className="animar-surgir text-sm text-erro">{estado.mensagem}</p> : null}
      <div className="flex-1" />
      <button type="submit" disabled={enviando} className="h-[52px] rounded-xl bg-marca text-base font-bold text-fundo disabled:opacity-60">
        {enviando ? "Salvando…" : "Cadastrar visitante"}
      </button>
    </form>
  );
}
