"use client";

import { useActionState } from "react";
import { Campo } from "@/componentes/Campo";
import { classeBotao, classeCampo } from "@/componentes/ui";
import { cadastrarLider, type EstadoCadastroLider } from "./acoes";

const inicial: EstadoCadastroLider = { tipo: "inicial" };
const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export function FormLider({ token }: { token: string }) {
  const [estado, acao, enviando] = useActionState(cadastrarLider.bind(null, token), inicial);
  const v = estado.tipo === "erro" ? estado.valores : undefined;

  return (
    <form action={acao} className="flex flex-col gap-4">
      <h2 className="font-titulo text-sm tracking-[1.5px] text-marca-claro uppercase">Seus dados</h2>
      <Campo rotulo="Nome completo" name="nome" defaultValue={v?.nome} autoComplete="name" required />
      <Campo rotulo="WhatsApp" name="telefone" defaultValue={v?.telefone} type="tel" inputMode="tel" placeholder="(00) 00000-0000" autoComplete="tel" required />
      <Campo rotulo="Usuário para entrar" name="usuario" defaultValue={v?.usuario} autoCapitalize="none" spellCheck={false} placeholder="Ex.: joao.silva" dica="Você também pode entrar com o telefone. Sem espaços." />
      <Campo rotulo="E-mail (opcional)" name="email" defaultValue={v?.email} type="email" autoComplete="email" />
      <Campo rotulo="Senha" name="senha" type="password" minLength={8} autoComplete="new-password" dica="Mínimo de 8 caracteres." required />

      <h2 className="mt-2 font-titulo text-sm tracking-[1.5px] text-marca-claro uppercase">Sua célula</h2>
      <Campo rotulo="Nome da célula" name="nomeCelula" defaultValue={v?.nomeCelula} placeholder="Ex.: Célula Esperança" required />
      <div className="grid grid-cols-2 gap-3">
        <label className="flex min-w-0 flex-col gap-1.5 text-sm text-[#c9c9c4]">
          Dia
          <select name="diaSemana" defaultValue={v?.diaSemana ?? "3"} className={classeCampo}>
            {DIAS.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select>
        </label>
        <Campo rotulo="Horário" name="horario" type="time" defaultValue={v?.horario ?? "20:00"} required />
      </div>
      <p className="-mt-1.5 text-xs text-suave">O endereço da célula você informa depois de entrar. Ele não fica público.</p>

      {estado.tipo === "erro" ? <p role="alert" className="animar-surgir text-sm text-erro">{estado.mensagem}</p> : null}
      <button type="submit" disabled={enviando} className={classeBotao}>{enviando ? "Criando…" : "Criar meu acesso"}</button>
    </form>
  );
}
