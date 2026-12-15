"use client";

import { useActionState, useState } from "react";
import { classeBotao, classeBotaoSecundario, classeCartao } from "@/componentes/ui";
import { novoConvite, type EstadoConvite } from "./acoes";

const inicial: EstadoConvite = { tipo: "inicial" };

export function GerarConvite() {
  const [estado, acao, gerando] = useActionState(novoConvite, inicial);
  const [copiado, setCopiado] = useState(false);

  return (
    <div className="flex flex-col gap-3">
      {estado.tipo === "ok" ? (
        <div className={`${classeCartao} flex flex-col gap-3 p-4`}>
          <p className="text-sm text-[#c9c9c4]">Link criado. Mande só para o líder (vale para 1 cadastro, por 7 dias):</p>
          <p className="break-all rounded-lg bg-fundo p-3 font-mono text-sm text-marca-claro">{estado.link}</p>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              className={classeBotaoSecundario}
              onClick={async () => { await navigator.clipboard.writeText(estado.link); setCopiado(true); }}
            >
              {copiado ? "Copiado ✓" : "Copiar"}
            </button>
            <a
              className={`${classeBotao} grid place-items-center`}
              href={`https://wa.me/?text=${encodeURIComponent(`Olá! Use este link para criar seu acesso de líder de célula na Vidas Sul: ${estado.link}`)}`}
              target="_blank"
              rel="noreferrer"
            >
              WhatsApp
            </a>
          </div>
        </div>
      ) : null}
      {estado.tipo === "erro" ? <p role="alert" className="animar-surgir text-sm text-erro">{estado.mensagem}</p> : null}
      <form action={() => { setCopiado(false); acao(); }}>
        <button type="submit" disabled={gerando} className={`${estado.tipo === "ok" ? classeBotaoSecundario : classeBotao} w-full`}>
          {gerando ? "Gerando…" : estado.tipo === "ok" ? "Gerar outro link" : "Gerar link de convite"}
        </button>
      </form>
    </div>
  );
}
