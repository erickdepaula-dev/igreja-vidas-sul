"use client";

import { useActionState } from "react";
import { Campo } from "@/componentes/Campo";
import { CampoBatismo, type Batizado } from "@/componentes/CampoBatismo";
import { CampoConjuge, type TipoConjuge } from "@/componentes/CampoConjuge";
import { classeBotao, classeCartao } from "@/componentes/ui";
import { salvarCadastro, type Resposta } from "./acoes";

type Props = {
  celulaId: string;
  pessoaId: string;
  nascimento: string;
  batizado: Batizado;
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
      <Campo rotulo="Nascimento" name="nascimento" inputMode="numeric" placeholder="dd/mm/aaaa" defaultValue={p.nascimento} required />
      <CampoBatismo batizado={p.batizado} data={p.batismo} />
      <CampoConjuge tipo={p.conjugeTipo} conjugeId={p.conjugeId} conjugeNome={p.conjugeNome} opcoes={p.opcoes} rotuloPessoa="É da célula" />
      {estado ? <p role="alert" className="animar-surgir text-sm text-erro">{estado.erro}</p> : null}
      <button type="submit" disabled={enviando} className={classeBotao}>{enviando ? "Salvando…" : "Salvar cadastro"}</button>
    </form>
  );
}
