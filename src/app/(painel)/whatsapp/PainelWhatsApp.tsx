"use client";

import { useActionState, useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Campo } from "@/componentes/Campo";
import { classeBotao, classeBotaoSecundario, classeCartao } from "@/componentes/ui";
import {
  alternarEnvios, desconectarWhatsApp, enviarTeste, salvarModelos, salvarServidor, verificarConexao,
  type Resposta, type StatusWhatsApp,
} from "./acoes";

function Retorno({ r }: { r: Resposta | null }) {
  if (!r) return null;
  return r.ok ? <p role="status" className="text-sm text-marca-claro">{r.mensagem}</p> : <p role="alert" className="text-sm text-erro">{r.erro}</p>;
}

function Cartao({ titulo, descricao, children }: { titulo: string; descricao?: string; children: React.ReactNode }) {
  return (
    <section className={`${classeCartao} flex flex-col gap-4 p-5`}>
      <div>
        <h2 className="font-semibold">{titulo}</h2>
        {descricao ? <p className="mt-0.5 text-sm text-suave">{descricao}</p> : null}
      </div>
      {children}
    </section>
  );
}

export function FormServidor({ url, chaveFinal }: { url: string; chaveFinal: string | null }) {
  const [r, acao, enviando] = useActionState(salvarServidor, null);
  return (
    <Cartao titulo="1. Servidor do WhatsApp" descricao="Dados da Evolution API. Peça ao suporte técnico se não souber.">
      <form action={acao} className="flex flex-col gap-4">
        <Campo rotulo="Endereço da Evolution API" name="url" type="url" defaultValue={url} placeholder="https://evolution.seudominio.com" required />
        <Campo
          rotulo="Chave da API (apikey)"
          name="chave"
          type="password"
          autoComplete="off"
          placeholder={chaveFinal ? `•••• ${chaveFinal} (deixe vazio para manter)` : "Cole a chave aqui"}
          required={!chaveFinal}
        />
        <Retorno r={r} />
        <button type="submit" disabled={enviando} className={classeBotao}>{enviando ? "Testando…" : "Salvar e testar"}</button>
      </form>
    </Cartao>
  );
}

const ROTULO_STATUS = {
  sem_config: { texto: "Não configurado", cor: "bg-borda text-suave" },
  desconectado: { texto: "Desconectado", cor: "bg-erro/20 text-erro" },
  conectando: { texto: "Aguardando leitura do QR", cor: "bg-[#3a3214] text-[#f2d35b]" },
  conectado: { texto: "Conectado", cor: "bg-marca-fundo text-marca-claro" },
} as const;

export function Conexao({ inicial }: { inicial: StatusWhatsApp }) {
  const [status, setStatus] = useState(inicial);
  const [pendente, iniciar] = useTransition();
  const [aviso, setAviso] = useState<Resposta | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const parar = useCallback(() => { if (timer.current) clearInterval(timer.current); timer.current = null; }, []);
  const acompanhar = useCallback(() => {
    parar();
    timer.current = setInterval(async () => {
      const s = await verificarConexao(false);
      setStatus((anterior) => ({ ...s, qr: s.status === "conectando" ? (s.qr ?? anterior.qr) : null }));
      if (s.status !== "conectando") parar();
    }, 5000);
  }, [parar]);
  useEffect(() => parar, [parar]);

  const conectar = () => iniciar(async () => {
    setAviso(null);
    const s = await verificarConexao(true);
    setStatus(s);
    if (s.status === "conectando") acompanhar();
  });
  const sair = () => iniciar(async () => {
    const r = await desconectarWhatsApp();
    setAviso(r);
    if (r.ok) setStatus({ status: "desconectado", qr: null, numero: null });
  });

  const rotulo = ROTULO_STATUS[status.status];
  return (
    <Cartao titulo="2. Conexão do número" descricao="Use um número só da igreja. Ele vai mandar as mensagens automáticas.">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${rotulo.cor}`}>{rotulo.texto}</span>
        {status.numero ? <span className="text-sm text-suave">+{status.numero}</span> : null}
      </div>
      {status.erro ? <p role="alert" className="text-sm text-erro">{status.erro}</p> : null}
      <Retorno r={aviso} />

      {status.qr ? (
        <div className="grid items-center gap-5 sm:grid-cols-2">
          <div className="mx-auto w-fit rounded-xl bg-white p-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- data URL gerada na hora */}
            <img src={status.qr} alt="QR Code para conectar o WhatsApp" className="size-64" />
          </div>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-[#c9c9c4]">
            <li>Abra o WhatsApp no celular da igreja.</li>
            <li>Toque em <b>Aparelhos conectados</b>.</li>
            <li>Toque em <b>Conectar um aparelho</b>.</li>
            <li>Aponte a câmera para este QR Code.</li>
            <li className="list-none pt-1 text-xs text-suave">A tela atualiza sozinha a cada 5 segundos.</li>
          </ol>
        </div>
      ) : null}

      {status.status === "sem_config" ? (
        <p className="text-sm text-suave">Salve o servidor acima para conectar.</p>
      ) : status.status === "conectado" ? (
        <button type="button" onClick={sair} disabled={pendente} className={`${classeBotaoSecundario} border-erro text-erro`}>
          {pendente ? "Desconectando…" : "Desconectar número"}
        </button>
      ) : (
        <button type="button" onClick={conectar} disabled={pendente} className={classeBotao}>
          {pendente ? "Gerando…" : status.qr ? "Gerar novo QR Code" : "Conectar WhatsApp"}
        </button>
      )}
    </Cartao>
  );
}

export function Envios({ ativos, conectado, fila }: { ativos: boolean; conectado: boolean; fila: { boasVindas: number; avisos: number } }) {
  const [ligado, setLigado] = useState(ativos);
  const [pendente, iniciar] = useTransition();
  const [r, setR] = useState<Resposta | null>(null);
  const [rTeste, acaoTeste, testando] = useActionState(enviarTeste, null);

  return (
    <Cartao titulo="3. Envios automáticos" descricao="Boas-vindas 24h após a visita, aviso ao líder, parabéns e avisos. Só entre 9h e 20h, com intervalo entre mensagens.">
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
        <span className="text-sm">{ligado ? "Ligados" : "Pausados"}</span>
        <input
          type="checkbox"
          role="switch"
          checked={ligado}
          disabled={pendente}
          onChange={(e) => {
            const v = e.target.checked;
            setLigado(v);
            iniciar(async () => setR(await alternarEnvios(v)));
          }}
          className="peer sr-only"
        />
        <span aria-hidden="true" className="relative h-7 w-12 rounded-full bg-borda transition peer-checked:bg-marca after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-texto after:transition peer-checked:after:translate-x-5" />
      </label>
      <Retorno r={r} />
      {!conectado ? <p className="text-sm text-erro">Nada é enviado enquanto o número estiver desconectado.</p> : null}
      <p className="text-sm text-suave">Na fila agora: {fila.boasVindas} boas-vindas · {fila.avisos} mensagens de aviso.</p>

      <form action={acaoTeste} className="flex flex-col gap-3 border-t border-linha pt-4">
        <div className="flex items-end gap-3">
          <div className="flex-1"><Campo rotulo="Enviar mensagem de teste para" name="telefone" type="tel" inputMode="tel" placeholder="(00) 00000-0000" required /></div>
          <button type="submit" disabled={testando || !conectado} className="h-12 shrink-0 rounded-[10px] border border-marca px-4 text-sm font-semibold text-marca disabled:opacity-50">
            {testando ? "Enviando…" : "Testar"}
          </button>
        </div>
        <Retorno r={rTeste} />
      </form>
    </Cartao>
  );
}

export type Modelo = { chave: string; titulo: string; texto: string; variaveis: string[]; padrao: string };

export function Textos({ modelos }: { modelos: Modelo[] }) {
  const [r, acao, enviando] = useActionState(salvarModelos, null);
  const refs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  return (
    <Cartao titulo="4. Textos das mensagens" descricao="As palavras entre chaves são trocadas automaticamente. Ex.: {nome} vira o nome da pessoa.">
      <form action={acao} className="flex flex-col gap-5">
        {modelos.map((m) => (
          <div key={m.chave} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor={`modelo-${m.chave}`} className="text-sm font-semibold">{m.titulo}</label>
              <button
                type="button"
                className="text-xs text-suave underline"
                onClick={() => { const t = refs.current[m.chave]; if (t) t.value = m.padrao; }}
              >
                restaurar padrão
              </button>
            </div>
            <textarea
              id={`modelo-${m.chave}`}
              ref={(el) => { refs.current[m.chave] = el; }}
              name={m.chave}
              rows={m.chave === "rodape" ? 2 : 4}
              defaultValue={m.texto}
              className="rounded-[10px] border border-borda bg-fundo p-3.5 text-base text-texto"
            />
            {m.variaveis.length ? <p className="text-xs text-suave">Pode usar: {m.variaveis.join(", ")}</p> : null}
          </div>
        ))}
        <Retorno r={r} />
        <button type="submit" disabled={enviando} className={classeBotao}>{enviando ? "Salvando…" : "Salvar textos"}</button>
      </form>
    </Cartao>
  );
}
