import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { pode } from "@/acesso/pode";
import { classeCartao, dataHoraBr, Lista, Pagina, Secao } from "@/componentes/ui";
import type { ChaveModelo } from "@/generated/prisma/enums";
import { PROVEDORES } from "@/integracoes/ia";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { LIMITE_BOAS_VINDAS_MS } from "@/mensagens/despachante";
import { MODELOS_PADRAO, VARIAVEIS_MODELO } from "@/mensagens/modelosPadrao";
import { telefoneLegivel } from "@/mensagens/whatsapp";
import { destinatariosDeAviso, progressoAviso } from "@/pastor/avisos";
import { FormAviso } from "../avisos/FormAviso";
import { mudarModoConversa, verificarConexao } from "./acoes";
import { Conexao, Envios, FormIA, ResponderConversa, Textos } from "./PainelWhatsApp";

const ABAS = [
  { id: "conexao", rotulo: "Conexão" },
  { id: "ia", rotulo: "Atendente IA" },
  { id: "mensagens", rotulo: "Mensagens" },
  { id: "avisos", rotulo: "Avisos" },
  { id: "conversas", rotulo: "Conversas" },
] as const;
type Aba = (typeof ABAS)[number]["id"];

const TITULOS: Record<ChaveModelo, string> = {
  boas_vindas: "Boas-vindas ao visitante",
  aviso_lider: "Aviso ao líder (novo visitante perto da célula)",
  parabens: "Parabéns de aniversário",
  rodape: "Rodapé (vai no fim de toda mensagem para membros e visitantes)",
};

const TRINTA_DIAS = 30 * 24 * 3_600_000;
const desde = (ms: number) => new Date(Date.now() - ms);

/** Visitantes que ainda vão receber boas-vindas (dentro do prazo de 7 dias). */
function boasVindasNaFila(igrejaId: string) {
  return db.pessoa.count({
    where: {
      igrejaId, consentimentoEm: { not: null }, optOutEm: null, envios: { none: { chave: "boas_vindas" } },
      visitas: { some: { em: { gte: desde(LIMITE_BOAS_VINDAS_MS) } } },
    },
  });
}

async function metricas(igrejaId: string) {
  const [automaticas, avisos, respostas, comIA, aguardando, saidas] = await Promise.all([
    db.mensagemEnviada.count({ where: { pessoa: { igrejaId }, enviadaEm: { gte: desde(TRINTA_DIAS) } } }),
    db.avisoEnvio.count({ where: { status: "enviado", aviso: { igrejaId }, enviadoEm: { gte: desde(TRINTA_DIAS) } } }),
    db.mensagemConversa.count({ where: { autor: { in: ["ia", "equipe"] }, conversa: { igrejaId }, em: { gte: desde(TRINTA_DIAS) } } }),
    db.conversa.count({ where: { igrejaId, modo: "ia", atualizadaEm: { gte: desde(TRINTA_DIAS) } } }),
    db.conversa.count({ where: { igrejaId, modo: "humano", naoLida: true } }),
    db.pessoa.count({ where: { igrejaId, optOutEm: { not: null } } }),
  ]);
  return { enviadas: automaticas + avisos + respostas, comIA, aguardando, saidas };
}

type Props = { searchParams: Promise<{ aba?: string; conversa?: string }> };

/** WhatsApp e IA (só o pastor), no modelo do painel do barber: métricas e abas. */
export default async function WhatsApp({ searchParams }: Props) {
  const { ator, igrejaId } = await exigirSessao();
  if (!pode(ator, "dashboard:ver")) redirect("/");
  const params = await searchParams;
  const aba: Aba = ABAS.some((a) => a.id === params.aba) ? (params.aba as Aba) : "conexao";

  // Primeiro o status: ele cria a configuração da igreja no primeiro acesso.
  const status = await verificarConexao(false);
  const [config, m] = await Promise.all([db.configuracaoWhatsApp.findUnique({ where: { igrejaId } }), metricas(igrejaId)]);
  const conectado = status.status === "conectado";

  let conteudo: ReactNode;
  if (aba === "conexao") {
    const [boasVindas, avisos] = await Promise.all([
      boasVindasNaFila(igrejaId),
      db.avisoEnvio.count({ where: { status: "pendente", aviso: { igrejaId } } }),
    ]);
    conteudo = (
      <>
        <Conexao inicial={status} />
        {config ? <Envios ativos={config.enviosAtivos} conectado={conectado} fila={{ boasVindas, avisos }} /> : null}
      </>
    );
  } else if (aba === "ia") {
    const ia = await db.configuracaoIA.findUnique({ where: { igrejaId } });
    conteudo = (
      <FormIA
        // Remonta após salvar: o React limpa o formulário e a tela voltava para o provedor antigo.
        key={`${ia?.provedor}-${ia?.chaveApi?.slice(-4)}-${ia?.ativo}-${ia?.modelo}`}
        provedores={Object.entries(PROVEDORES).map(([id, p]) => ({ id, ...p }))}
        dados={{
          provedor: ia?.provedor ?? "anthropic",
          modelo: ia?.modelo ?? "",
          chaveFinal: ia?.chaveApi ? ia.chaveApi.slice(-4) : null,
          ativo: ia?.ativo ?? false,
          nomeAtendente: ia?.nomeAtendente ?? "Assistente da Vidas Sul",
          instrucoes: ia?.instrucoes ?? "",
          palavrasHumano: ia?.palavrasHumano ?? ["pastor", "atendente", "pessoa", "humano"],
          mensagemTransferencia: ia?.mensagemTransferencia ?? "Certo! Vou chamar alguém da nossa equipe para falar com você. Aguarde um pouquinho. 🙏",
        }}
      />
    );
  } else if (aba === "mensagens") {
    const modelos = await db.mensagemModelo.findMany({ where: { igrejaId } });
    conteudo = (
      <Textos
        modelos={(Object.keys(MODELOS_PADRAO) as ChaveModelo[]).map((chave) => ({
          chave,
          titulo: TITULOS[chave],
          texto: modelos.find((x) => x.chave === chave)?.texto ?? MODELOS_PADRAO[chave],
          variaveis: VARIAVEIS_MODELO[chave],
          padrao: MODELOS_PADRAO[chave],
        }))}
      />
    );
  } else if (aba === "avisos") {
    conteudo = await abaAvisos(igrejaId, conectado && !!config?.enviosAtivos);
  } else {
    conteudo = await abaConversas(igrejaId, params.conversa, conectado);
  }

  return (
    <Pagina largura="6xl">
      <header>
        <h1 className="text-2xl font-bold">WhatsApp e IA</h1>
        <p className="mt-1 text-sm text-suave">Conexão do número da igreja, atendente de IA, mensagens automáticas, avisos e conversas.</p>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Metrica rotulo="Mensagens enviadas (30 dias)" valor={m.enviadas} />
        <Metrica rotulo="Conversas com IA" valor={m.comIA} />
        <Metrica rotulo="Aguardando a equipe" valor={m.aguardando} alerta={m.aguardando > 0} href="/whatsapp?aba=conversas" />
        <Metrica rotulo="Saíram das mensagens" valor={m.saidas} href="/saidas" />
      </div>

      <nav aria-label="Abas do WhatsApp" className="-mx-5 overflow-x-auto px-5">
        <div className="flex min-w-max gap-1 rounded-xl border border-borda bg-cartao p-1">
          {ABAS.map((a) => (
            <Link
              key={a.id}
              href={`/whatsapp?aba=${a.id}`}
              aria-current={aba === a.id ? "page" : undefined}
              className="flex h-10 items-center gap-1.5 rounded-lg px-4 text-sm font-semibold text-suave hover:text-texto aria-[current=page]:bg-marca-fundo aria-[current=page]:text-marca-claro"
            >
              {a.rotulo}
              {a.id === "conversas" && m.aguardando ? <span className="rounded-full bg-erro px-1.5 text-xs text-fundo">{m.aguardando}</span> : null}
            </Link>
          ))}
        </div>
      </nav>

      {conteudo}
    </Pagina>
  );
}

function Metrica({ rotulo, valor, alerta, href }: { rotulo: string; valor: number; alerta?: boolean; href?: string }) {
  const corpo = (
    <>
      <span className="text-xs text-suave">{rotulo}</span>
      <span className={`text-2xl font-semibold tabular-nums ${alerta ? "text-erro" : ""}`}>{valor}</span>
    </>
  );
  const classe = `${classeCartao} flex flex-col gap-1 p-4`;
  return href ? <Link href={href} className={`${classe} hover:border-marca-borda`}>{corpo}</Link> : <div className={classe}>{corpo}</div>;
}

async function abaAvisos(igrejaId: string, podeEnviar: boolean) {
  const [destinatarios, recentes] = await Promise.all([
    destinatariosDeAviso(igrejaId, db),
    db.aviso.findMany({ where: { igrejaId }, orderBy: { criadoEm: "desc" }, take: 10 }),
  ]);
  const progresso = await Promise.all(recentes.map((a) => progressoAviso(a.id, db)));
  return (
    <>
      {!podeEnviar ? (
        <Link href="/whatsapp?aba=conexao" className="rounded-xl border border-erro/50 bg-cartao p-4 text-sm">
          <b className="text-erro">WhatsApp desconectado ou envios pausados.</b>
          <span className="block text-[#c9c9c4]">O aviso fica na fila e só sai depois que você resolver na aba Conexão.</span>
        </Link>
      ) : null}
      <FormAviso destinatarios={destinatarios} />
      <Secao titulo="Avisos recentes">
        <Lista
          vazio="Nenhum aviso enviado ainda."
          itens={recentes.map((a, i) => {
            const p = progresso[i] ?? { total: 0, enviados: 0, falharam: 0, pendentes: 0 };
            return {
              chave: a.id,
              principal: a.texto,
              secundario: `${dataHoraBr(a.criadoEm)}${p.falharam ? ` · ${p.falharam} falharam` : ""}`,
              destaque: p.pendentes ? `${p.enviados}/${p.total} enviados` : `${p.enviados} enviados`,
            };
          })}
        />
      </Secao>
    </>
  );
}

const AUTOR = { contato: "", ia: "IA", equipe: "Equipe" } as const;

async function abaConversas(igrejaId: string, selecionada: string | undefined, conectado: boolean) {
  const conversas = await db.conversa.findMany({
    where: { igrejaId },
    orderBy: [{ naoLida: "desc" }, { atualizadaEm: "desc" }],
    take: 50,
    include: { mensagens: { orderBy: { em: "desc" }, take: 1 } },
  });
  const atual = selecionada ? await db.conversa.findFirst({ where: { id: selecionada, igrejaId } }) : null;
  const mensagens = atual
    ? await db.mensagemConversa.findMany({ where: { conversaId: atual.id }, orderBy: { em: "desc" }, take: 60 })
    : [];
  if (atual?.naoLida) await db.conversa.update({ where: { id: atual.id }, data: { naoLida: false } });
  const pessoas = await db.pessoa.findMany({ where: { igrejaId, telefone: { in: conversas.map((c) => c.telefone) } }, select: { telefone: true, nome: true } });
  const nomeDe = (c: { telefone: string; nomeContato: string | null }) => pessoas.find((p) => p.telefone === c.telefone)?.nome ?? c.nomeContato ?? telefoneLegivel(c.telefone);

  if (conversas.length === 0) {
    return <p className={`${classeCartao} p-4 text-sm text-suave`}>Nenhuma conversa ainda. Quando alguém mandar mensagem para o número da igreja, ela aparece aqui.</p>;
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <ul className={`${classeCartao} lg:h-[calc(100dvh-20rem)] lg:min-h-[480px] max-h-[75dvh] divide-y divide-linha overflow-y-auto ${atual ? "hidden lg:block" : ""}`}>
        {conversas.map((c) => (
          <li key={c.id}>
            <Link
              href={`/whatsapp?aba=conversas&conversa=${c.id}`}
              aria-current={atual?.id === c.id ? "page" : undefined}
              className="flex flex-col gap-0.5 px-4 py-3 hover:bg-linha aria-[current=page]:bg-marca-fundo"
            >
              <span className="flex items-center gap-2">
                <span className="flex-1 truncate text-sm font-semibold">{nomeDe(c)}</span>
                {c.naoLida ? <span className="size-2 rounded-full bg-erro" aria-label="não lida" /> : null}
                <span className={`rounded-full px-1.5 text-[10px] font-bold ${c.modo === "ia" ? "bg-marca-fundo text-marca-claro" : "bg-[#3a3214] text-[#f2d35b]"}`}>
                  {c.modo === "ia" ? "IA" : "EQUIPE"}
                </span>
              </span>
              <span className="truncate text-xs text-suave">{c.mensagens[0]?.texto ?? ""}</span>
            </Link>
          </li>
        ))}
      </ul>

      {atual ? (
        <section className={`${classeCartao} flex h-[75dvh] flex-col lg:h-[calc(100dvh-20rem)] lg:min-h-[480px]`}>
          <header className="flex items-center gap-3 border-b border-linha p-3">
            <Link href="/whatsapp?aba=conversas" className="grid size-10 place-items-center rounded-lg text-suave lg:hidden" aria-label="Voltar às conversas">‹</Link>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{nomeDe(atual)}</p>
              <p className="text-xs text-suave">{telefoneLegivel(atual.telefone)} · {atual.modo === "ia" ? "a IA está respondendo" : "com a equipe"}</p>
            </div>
            <form action={mudarModoConversa.bind(null, atual.id, atual.modo === "ia" ? "humano" : "ia")}>
              <button type="submit" className="h-10 rounded-lg border border-borda px-3 text-xs font-semibold">
                {atual.modo === "ia" ? "Assumir conversa" : "Devolver para a IA"}
              </button>
            </form>
          </header>
          {/* Mais nova primeiro + coluna invertida: a conversa já abre no fim, como no WhatsApp. */}
          <ol className="flex min-h-0 flex-1 flex-col-reverse gap-2 overflow-y-auto p-3">
            {mensagens.map((msg) => (
              <li key={msg.id} className={`max-w-[75%] shrink-0 rounded-xl px-3 py-2 text-sm ${msg.autor === "contato" ? "self-start bg-linha" : "self-end bg-marca-fundo text-[#d8eed3]"}`}>
                {AUTOR[msg.autor] ? <span className="block text-[10px] font-bold text-marca-claro">{AUTOR[msg.autor]}</span> : null}
                <span className="whitespace-pre-wrap">{msg.texto}</span>
                <span className="mt-0.5 block text-right text-[10px] text-suave">{dataHoraBr(msg.em)}</span>
              </li>
            ))}
          </ol>
          <ResponderConversa conversaId={atual.id} conectado={conectado} />
        </section>
      ) : (
        <p className={`${classeCartao} hidden p-4 text-sm text-suave lg:block`}>Escolha uma conversa para ver as mensagens e responder.</p>
      )}
    </div>
  );
}
