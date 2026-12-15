"use client";

import { ConfirmarAcao } from "@/componentes/ConfirmarAcao";
import { useActionState, useState, useTransition } from "react";
import { Campo } from "@/componentes/Campo";
import { classeBotao, classeCartao } from "@/componentes/ui";
import { alternarAcesso, conferirUsuario, novaSenha, novoMembro, salvarCelulasDoLider, salvarMembro, type Resposta } from "./acoes";

export const ROTULO_PAPEL: Record<string, { nome: string; dica: string }> = {
  pastor: { nome: "Pastor", dica: "Acesso a tudo, inclusive WhatsApp, IA e equipe" },
  diacono: { nome: "Diácono", dica: "Cadastra visitantes no culto" },
  lider: { nome: "Líder de célula", dica: "Painel da própria célula" },
  financeiro_lancar: { nome: "Financeiro (lança)", dica: "Lança dízimos, ofertas e despesas" },
  financeiro_ver: { nome: "Financeiro (só vê)", dica: "Só consulta o financeiro" },
};

function Retorno({ r }: { r: Resposta }) {
  if (!r) return null;
  return r.ok ? <p role="status" className="animar-surgir text-sm text-marca-claro">{r.mensagem}</p> : <p role="alert" className="animar-surgir text-sm text-erro">{r.erro}</p>;
}

/** Campo de usuário que avisa na hora se o nome já existe. */
function CampoUsuario({ inicial, atual }: { inicial?: string; atual?: string }) {
  const [aviso, setAviso] = useState<"disponivel" | "em_uso" | "invalido" | null>(null);
  const [, iniciar] = useTransition();
  return (
    <div className="flex flex-col gap-1">
      <Campo
        rotulo="Usuário"
        name="usuario"
        defaultValue={inicial}
        autoCapitalize="none"
        spellCheck={false}
        placeholder="Ex.: erick"
        onChange={() => setAviso(null)}
        onBlur={(e) => {
          const v = e.currentTarget.value.trim();
          if (!v || v.toLowerCase() === atual) return setAviso(null);
          iniciar(async () => setAviso(await conferirUsuario(v)));
        }}
      />
      {aviso === "em_uso" ? <span role="alert" className="animar-surgir text-xs text-erro">Esse usuário já existe. Escolha outro.</span> : null}
      {aviso === "invalido" ? <span className="text-xs text-erro">Use 3 a 30 letras, números, ponto ou _ (sem espaço).</span> : null}
      {aviso === "disponivel" ? <span className="text-xs text-marca-claro">Disponível ✓</span> : null}
    </div>
  );
}

function EscolherPapeis({ marcados }: { marcados: string[] }) {
  return (
    <fieldset className="grid gap-2 sm:grid-cols-2">
      <legend className="mb-1.5 text-sm text-[#c9c9c4]">Papéis</legend>
      {Object.entries(ROTULO_PAPEL).map(([id, p]) => (
        <label key={id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-borda p-3 has-checked:border-marca has-checked:bg-marca-fundo">
          <input type="checkbox" name="papel" value={id} defaultChecked={marcados.includes(id)} className="mt-0.5 size-5 shrink-0 accent-marca" />
          <span>
            <span className="block text-sm font-semibold">{p.nome}</span>
            <span className="block text-xs text-suave">{p.dica}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function CamposIdentificacao(v: { nome?: string; usuario?: string; email?: string; telefone?: string; atual?: string }) {
  return (
    <>
      <Campo rotulo="Nome" name="nome" defaultValue={v.nome} required />
      <div className="grid gap-3 sm:grid-cols-3">
        <CampoUsuario inicial={v.usuario} atual={v.atual} />
        <Campo rotulo="Telefone" name="telefone" type="tel" inputMode="tel" defaultValue={v.telefone} placeholder="(00) 00000-0000" />
        <Campo rotulo="E-mail" name="email" type="email" defaultValue={v.email} />
      </div>
      <p className="-mt-2 text-xs text-suave">A pessoa entra com qualquer um dos três. Preencha pelo menos um.</p>
    </>
  );
}

export function NovoMembro() {
  const [r, acao, enviando] = useActionState(novoMembro, null);
  return (
    <form action={acao} key={r?.ok ? r.rodada : 0} className={`${classeCartao} flex flex-col gap-4 p-4`}>
      <CamposIdentificacao />
      <Campo rotulo="Senha provisória" name="senha" type="text" autoComplete="off" minLength={8} required dica="Mínimo de 8 caracteres. Passe para a pessoa trocar depois." />
      <EscolherPapeis marcados={["diacono"]} />
      <Retorno r={r} />
      <button type="submit" disabled={enviando} className={classeBotao}>{enviando ? "Criando…" : "Criar conta"}</button>
    </form>
  );
}

export type CelulaOpcao = { id: string; nome: string; lideres: string };
export type DadosMembro = { id: string; nome: string; usuario: string; email: string; telefone: string; papeis: string[]; ativo: boolean; celulas: string[] };

export function EditarMembro({ m, souEu, celulas }: { m: DadosMembro; souEu: boolean; celulas: CelulaOpcao[] }) {
  const [r, acao, salvando] = useActionState(salvarMembro.bind(null, m.id), null);
  const [rSenha, acaoSenha, trocando] = useActionState(novaSenha.bind(null, m.id), null);
  const [rAcesso, setRAcesso] = useState<Resposta>(null);
  const [pendente, iniciar] = useTransition();

  return (
    <div className="flex flex-col gap-4 border-t border-linha p-4">
      <form action={acao} className="flex flex-col gap-4">
        <CamposIdentificacao nome={m.nome} usuario={m.usuario} email={m.email} telefone={m.telefone} atual={m.usuario} />
        <EscolherPapeis marcados={m.papeis} />
        <Retorno r={r} />
        <button type="submit" disabled={salvando} className={classeBotao}>{salvando ? "Salvando…" : "Salvar alterações"}</button>
      </form>

      {m.papeis.includes("lider") ? <CelulasDoLider alvoId={m.id} marcadas={m.celulas} celulas={celulas} /> : null}

      <form action={acaoSenha} className="flex flex-col gap-2 border-t border-linha pt-4">
        <div className="flex items-end gap-3">
          <div className="flex-1"><Campo rotulo="Nova senha provisória" name="senha" type="text" autoComplete="off" minLength={8} required /></div>
          <button type="submit" disabled={trocando} className="h-12 shrink-0 rounded-[10px] border border-marca px-4 text-sm font-semibold text-marca">
            {trocando ? "…" : "Trocar senha"}
          </button>
        </div>
        <Retorno r={rSenha} />
      </form>

      {!souEu ? (
        <div className="flex flex-col gap-2 border-t border-linha pt-4">
          {m.ativo ? (
            <ConfirmarAcao
              disabled={pendente}
              pergunta={`Remover o acesso de ${m.nome}?`}
              confirmar="Remover"
              onConfirmar={() => iniciar(async () => setRAcesso(await alternarAcesso(m.id, false)))}
              className="h-11 rounded-lg border border-erro px-4 text-sm font-semibold text-erro"
            >
              Remover acesso
            </ConfirmarAcao>
          ) : (
            <button
              type="button"
              disabled={pendente}
              onClick={() => iniciar(async () => setRAcesso(await alternarAcesso(m.id, true)))}
              className="h-11 rounded-lg border border-marca px-4 text-sm font-semibold text-marca"
            >
              Devolver acesso
            </button>
          )}
          <p className="text-xs text-suave">{m.ativo ? "A pessoa sai na hora e não consegue mais entrar. O histórico fica guardado." : "A pessoa volta a entrar com os mesmos dados."}</p>
          <Retorno r={rAcesso} />
        </div>
      ) : null}
    </div>
  );
}

/** O pastor escolhe as células que o líder lidera (uma célula pode ter mais de um líder). */
function CelulasDoLider({ alvoId, marcadas, celulas }: { alvoId: string; marcadas: string[]; celulas: CelulaOpcao[] }) {
  const [r, acao, salvando] = useActionState(salvarCelulasDoLider.bind(null, alvoId), null);
  return (
    <form action={acao} className="flex flex-col gap-3 border-t border-linha pt-4">
      <p className="text-sm font-semibold">Células que lidera</p>
      {celulas.length === 0 ? (
        <p className="text-sm text-suave">Nenhuma célula criada ainda. O líder pode criar a dele ao entrar.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {celulas.map((c) => (
            <label key={c.id} className="flex min-h-11 items-center gap-3 rounded-lg border border-borda px-3 py-2 text-sm has-[:checked]:border-marca has-[:checked]:bg-marca-fundo">
              <input type="checkbox" name="celula" value={c.id} defaultChecked={marcadas.includes(c.id)} className="size-5 shrink-0 accent-marca" />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{c.nome}</span>
                <span className="block truncate text-xs text-suave">{c.lideres ? `Líder: ${c.lideres}` : "Sem líder"}</span>
              </span>
            </label>
          ))}
        </div>
      )}
      <Retorno r={r} />
      {celulas.length > 0 ? (
        <button type="submit" disabled={salvando} className="h-12 rounded-[10px] border border-marca px-4 text-sm font-semibold text-marca">
          {salvando ? "Salvando…" : "Salvar células"}
        </button>
      ) : null}
    </form>
  );
}
