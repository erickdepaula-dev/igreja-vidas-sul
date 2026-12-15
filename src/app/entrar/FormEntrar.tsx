"use client";

import { useActionState } from "react";
import { Campo } from "@/componentes/Campo";
import { entrar, type EstadoEntrar } from "./acoes";

const inicial: EstadoEntrar = { erro: null, email: "" };

export function FormEntrar() {
  const [estado, acao, enviando] = useActionState(entrar, inicial);
  return (
    <form action={acao} className="flex flex-col gap-4">
      <Campo rotulo="Usuário, telefone ou e-mail" name="email" defaultValue={estado.email} autoComplete="username" autoCapitalize="none" spellCheck={false} required />
      <Campo rotulo="Senha" name="senha" type="password" autoComplete="current-password" required />
      {estado.erro ? (
        <p role="alert" className="animar-surgir text-sm text-erro">{estado.erro}</p>
      ) : null}
      <button
        type="submit"
        disabled={enviando}
        className="h-[52px] rounded-xl bg-marca text-base font-bold text-fundo disabled:opacity-60"
      >
        {enviando ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
