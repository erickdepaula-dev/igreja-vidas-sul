"use client";

import { useState } from "react";
import { classeBotao, classeBotaoSecundario, classeCartao } from "@/componentes/ui";

/** Link público de cadastro de membros, para o pastor mandar no grupo da igreja. */
export function LinkCadastro({ link }: { link: string }) {
  const [copiado, setCopiado] = useState(false);
  const texto = `Olá, igreja! Façam o cadastro de membros da Vidas Sul e escolham o seu líder de célula: ${link}`;
  return (
    <div className={`${classeCartao} flex flex-col gap-3 p-4`}>
      <p className="text-sm text-[#c9c9c4]">Mande no grupo da igreja <b>depois</b> que os líderes tiverem se cadastrado: cada pessoa escolhe o líder e entra na célula dele.</p>
      <p className="break-all rounded-lg bg-fundo p-3 font-mono text-sm text-marca-claro">{link}</p>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className={classeBotaoSecundario} onClick={async () => { await navigator.clipboard.writeText(link); setCopiado(true); }}>
          {copiado ? "Copiado ✓" : "Copiar"}
        </button>
        <a className={`${classeBotao} grid place-items-center`} href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer">
          WhatsApp
        </a>
      </div>
    </div>
  );
}
