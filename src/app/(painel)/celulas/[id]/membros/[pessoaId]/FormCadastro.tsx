"use client";

import { useActionState } from "react";
import { Campo } from "@/componentes/Campo";
import { CampoConjuge, type TipoConjuge } from "@/componentes/CampoConjuge";
import { classeBotao, classeCartao } from "@/componentes/ui";
import { salvarCadastro, type Resposta } from "./acoes";

type Props = {
  celulaId: string;
  pessoaId: string;
  nascimento: string;
  batismo: string;
  conjugeTipo: TipoConjuge;
  conjugeId: string;
  conjugeNome: string;
  opcoes: { id: string; nome: string }[];
};

export function FormCadastro(p: Props) {
  const [estado, acao, enviando] = useActionState<Resposta, FormData>(salvarCadastro.bind(null, p.celulaId, p.pessoaId), null);
  return (
    <form action={acao} className={`${classeCartao} flex flex-col gap-5 p-4`}>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Nascimento" name="nascimento" inputMode="numeric" placeholder="dd/mm/aaaa" defaultValue={p.nascimento} required />
        <Campo rotulo="Batismo (opcional)" name="batismo" inputMode="numeric" placeholder="dd/mm/aaaa" defaultValue={p.batismo} />
      </div>
      <CampoConjuge tipo={p.conjugeTipo} conjugeId={p.conjugeId} conjugeNome={p.conjugeNome} opcoes={p.opcoes} rotuloPessoa="É da célula" />
      {estado ? <p role="alert" className="text-sm text-erro">{estado.erro}</p> : null}
      <button type="submit" disabled={enviando} className={classeBotao}>{enviando ? "Salvando…" : "Salvar cadastro"}</button>
    </form>
  );
}
