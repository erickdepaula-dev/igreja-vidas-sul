"use client";

import { useActionState } from "react";
import { Campo } from "@/componentes/Campo";
import { classeBotao, classeCartao } from "@/componentes/ui";
import { salvarMeusDados, trocarMinhaSenha, type Resposta } from "./acoes";

function Retorno({ r }: { r: Resposta }) {
  if (!r) return null;
  return r.ok ? <p role="status" className="animar-surgir text-sm text-marca-claro">{r.mensagem}</p> : <p role="alert" className="animar-surgir text-sm text-erro">{r.erro}</p>;
}

export function MeusDados(v: { nome: string; usuario: string; telefone: string; email: string }) {
  const [r, acao, salvando] = useActionState(salvarMeusDados, null);
  return (
    <form action={acao} className={`${classeCartao} flex flex-col gap-4 p-4`}>
      <Campo rotulo="Nome" name="nome" defaultValue={v.nome} autoComplete="name" required />
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Usuário" name="usuario" defaultValue={v.usuario} autoCapitalize="none" spellCheck={false} placeholder="Ex.: erick" />
        <Campo rotulo="Telefone" name="telefone" type="tel" defaultValue={v.telefone} placeholder="(00) 00000-0000" />
        <div className="sm:col-span-2"><Campo rotulo="E-mail" name="email" type="email" defaultValue={v.email} /></div>
      </div>
      <p className="-mt-2 text-xs text-suave">Você entra com qualquer um dos três. Se o usuário já existir, avisamos.</p>
      <Retorno r={r} />
      <button type="submit" disabled={salvando} className={classeBotao}>{salvando ? "Salvando…" : "Salvar dados"}</button>
    </form>
  );
}

export function TrocarSenha() {
  const [r, acao, trocando] = useActionState(trocarMinhaSenha, null);
  return (
    <form action={acao} className={`${classeCartao} flex flex-col gap-4 p-4`}>
      <Campo rotulo="Senha atual" name="atual" type="password" autoComplete="current-password" required />
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Senha nova" name="nova" type="password" autoComplete="new-password" minLength={8} required dica="Mínimo de 8 caracteres." />
        <Campo rotulo="Repita a senha nova" name="confirmar" type="password" autoComplete="new-password" minLength={8} required />
      </div>
      <Retorno r={r} />
      <button type="submit" disabled={trocando} className={classeBotao}>{trocando ? "Trocando…" : "Trocar senha"}</button>
    </form>
  );
}
