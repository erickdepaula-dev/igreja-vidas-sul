"use client";

import { useState, useTransition } from "react";
import type { Previa } from "@/importacao/importarMembros";
import { classeBotao, classeBotaoSecundario, classeCartao } from "@/componentes/ui";
import { confirmar, previa } from "./acoes";

type Etapa =
  | { tipo: "escolher"; erro?: string }
  | { tipo: "previa"; csv: string; previa: Extract<Previa, { ok: true }> }
  | { tipo: "feito"; criados: number; atualizados: number };

export function Importador() {
  const [etapa, setEtapa] = useState<Etapa>({ tipo: "escolher" });
  const [pendente, iniciar] = useTransition();

  function escolherArquivo(arquivo: File | undefined) {
    if (!arquivo) return;
    iniciar(async () => {
      const csv = await arquivo.text();
      const r = await previa(csv);
      setEtapa(r.ok ? { tipo: "previa", csv, previa: r } : { tipo: "escolher", erro: r.erro });
    });
  }

  if (etapa.tipo === "feito") {
    return (
      <div role="status" className={`animar-surgir ${classeCartao} p-4`}>
        <p className="font-semibold text-marca-claro">Importação concluída.</p>
        <p className="mt-1 text-sm text-[#c9c9c4]">{etapa.criados} membro(s) criados e {etapa.atualizados} atualizados.</p>
        <p className="mt-2 text-xs text-suave">Os membros importados só recebem mensagens depois que o líder registrar o aceite deles.</p>
      </div>
    );
  }

  if (etapa.tipo === "previa") {
    const { linhas, erros } = etapa.previa;
    const csv = etapa.csv;
    return (
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-3 gap-3 text-center">
          <Contagem rotulo="Novos" valor={linhas.filter((l) => l.acao === "criar").length} />
          <Contagem rotulo="Atualizar" valor={linhas.filter((l) => l.acao === "atualizar").length} />
          <Contagem rotulo="Com erro" valor={erros.length} erro={erros.length > 0} />
        </div>

        {erros.length > 0 ? (
          <div className="rounded-xl border border-erro/40 bg-cartao">
            <h3 className="border-b border-linha px-4 py-3 text-sm font-semibold text-erro">Corrija na planilha e envie de novo</h3>
            <ul className="max-h-72 divide-y divide-linha overflow-auto">
              {erros.map((e) => (
                <li key={`${e.linha}-${e.erro}`} className="px-4 py-2.5 text-sm"><span className="text-suave">Linha {e.linha}:</span> {e.erro}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className={classeCartao}>
          <h3 className="border-b border-linha px-4 py-3 text-sm font-semibold">Prévia</h3>
          <ul className="max-h-96 divide-y divide-linha overflow-auto">
            {linhas.map((l) => (
              <li key={l.linha} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 truncate">{l.nome}<span className="text-suave"> · {l.celula ?? "sem célula"}</span></span>
                <span className={`shrink-0 text-xs ${l.acao === "criar" ? "text-marca-claro" : "text-suave"}`}>{l.acao === "criar" ? "novo" : "atualizar"}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button type="button" className={classeBotaoSecundario} onClick={() => setEtapa({ tipo: "escolher" })}>Outra planilha</button>
          <button
            type="button"
            disabled={pendente || erros.length > 0 || linhas.length === 0}
            className={classeBotao}
            onClick={() =>
              iniciar(async () => {
                const r = await confirmar(csv);
                setEtapa(r.ok ? { tipo: "feito", criados: r.criados, atualizados: r.atualizados } : { tipo: "escolher", erro: r.erro });
              })
            }
          >
            {pendente ? "Gravando…" : `Importar ${linhas.length}`}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <label className={`${classeCartao} flex cursor-pointer flex-col items-center gap-2 border-dashed p-8 text-center`}>
        <span className="font-semibold">{pendente ? "Lendo planilha…" : "Escolher arquivo CSV"}</span>
        <span className="text-xs text-suave">No Excel ou Google Planilhas: Arquivo → Baixar/Salvar como → CSV</span>
        <input type="file" accept=".csv,text/csv" className="sr-only" disabled={pendente} onChange={(e) => escolherArquivo(e.target.files?.[0])} />
      </label>
      {etapa.erro ? <p role="alert" className="animar-surgir text-sm text-erro">{etapa.erro}</p> : null}
    </div>
  );
}

function Contagem({ rotulo, valor, erro }: { rotulo: string; valor: number; erro?: boolean }) {
  return (
    <div className={`${classeCartao} p-3`}>
      <p className={`text-2xl font-semibold ${erro ? "text-erro" : ""}`}>{valor}</p>
      <p className="text-xs text-suave">{rotulo}</p>
    </div>
  );
}
