"use client";

import { useActionState } from "react";
import { Campo } from "@/componentes/Campo";
import { CampoBatismo, type Batizado } from "@/componentes/CampoBatismo";
import { CampoConjuge, type TipoConjuge } from "@/componentes/CampoConjuge";
import { classeBotao, classeCampo, classeCartao } from "@/componentes/ui";
import { salvarPessoa, type Resposta } from "./acoes";

type Props = {
  pessoaId: string;
  nome: string;
  telefone: string;
  nascimento: string;
  celulaId: string;
  status: string;
  celulas: { id: string; nome: string; lider: string }[];
  status_opcoes: [string, string][];
  batizado: Batizado;
  batismo: string;
  conjuge: { tipo: TipoConjuge; id: string; nome: string };
  pessoas: { id: string; nome: string }[];
};

export function FormPessoa(p: Props) {
  const [r, acao, salvando] = useActionState<Resposta, FormData>(salvarPessoa.bind(null, p.pessoaId), null);
  return (
    <form action={acao} className={`${classeCartao} flex flex-col gap-4 p-4`}>
      <Campo rotulo="Nome" name="nome" defaultValue={p.nome} required />
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="WhatsApp" name="telefone" type="tel" defaultValue={p.telefone} required />
        <Campo rotulo="Nascimento" name="nascimento" inputMode="numeric" placeholder="dd/mm/aaaa" defaultValue={p.nascimento} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm text-[#c9c9c4]">
          Célula
          <select name="celulaId" defaultValue={p.celulaId} className={classeCampo}>
            <option value="">Sem célula</option>
            {p.celulas.map((c) => <option key={c.id} value={c.id}>{c.nome} · {c.lider}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm text-[#c9c9c4]">
          Situação
          <select name="status" defaultValue={p.status} className={classeCampo}>
            {p.status_opcoes.map(([v, rotulo]) => <option key={v} value={v}>{rotulo}</option>)}
          </select>
        </label>
      </div>
      <CampoBatismo batizado={p.batizado} data={p.batismo} permitirNaoInformado />
      <CampoConjuge tipo={p.conjuge.tipo} conjugeId={p.conjuge.id} conjugeNome={p.conjuge.nome} opcoes={p.pessoas} rotuloPessoa="Da igreja" />
      {r ? (r.ok ? <p role="status" className="animar-surgir text-sm text-marca-claro">Salvo.</p> : <p role="alert" className="animar-surgir text-sm text-erro">{r.erro}</p>) : null}
      <button type="submit" disabled={salvando} className={classeBotao}>{salvando ? "Salvando…" : "Salvar"}</button>
    </form>
  );
}
