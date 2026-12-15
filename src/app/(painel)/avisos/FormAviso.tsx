"use client";

import { useActionState } from "react";
import { classeBotao, classeCartao } from "@/componentes/ui";
import { enviarAviso, type EstadoAviso } from "./acoes";

const inicial: EstadoAviso = { tipo: "inicial" };

export function FormAviso({ destinatarios }: { destinatarios: number }) {
  const [estado, acao, enviando] = useActionState(enviarAviso, inicial);

  if (estado.tipo === "ok") {
    return (
      <div role="status" className={`animar-surgir ${classeCartao} p-4 text-sm leading-relaxed`}>
        <p className="font-semibold text-marca-claro">Aviso na fila.</p>
        <p className="mt-1 text-[#c9c9c4]">
          Vai para {estado.destinatarios} pessoa(s), uma de cada vez, com intervalo de 20 a 40 segundos para proteger o número.
          Acompanhe o progresso abaixo.
        </p>
      </div>
    );
  }

  return (
    <form action={acao} className={`${classeCartao} flex flex-col gap-3 p-4`}>
      <label className="flex flex-col gap-1.5 text-sm text-[#c9c9c4]">
        Mensagem
        <textarea
          name="texto"
          rows={5}
          required
          defaultValue={estado.tipo === "erro" ? estado.texto : undefined}
          placeholder="Ex.: Neste domingo teremos culto especial às 18h…"
          className="rounded-[10px] border border-borda bg-fundo p-3.5 text-base text-texto"
        />
      </label>
      <p className="text-xs text-suave">
        Será enviado a {destinatarios} membro(s) que autorizaram mensagens. O rodapé com a opção SAIR é incluído automaticamente. Limite de 1 aviso por dia.
      </p>
      {estado.tipo === "erro" ? <p role="alert" className="animar-surgir text-sm text-erro">{estado.mensagem}</p> : null}
      <button type="submit" disabled={enviando || destinatarios === 0} className={classeBotao}>
        {enviando ? "Enviando…" : `Enviar para ${destinatarios} pessoa(s)`}
      </button>
    </form>
  );
}
