import Link from "next/link";
import { notFound } from "next/navigation";
import { pode } from "@/acesso/pode";
import { passosDoVisitante } from "@/celulas/acompanharVisitante";
import { alertasDeFalta } from "@/celulas/presenca";
import { ultimoEncontro } from "@/celulas/resumoDoLider";
import { visitantesEncaminhados } from "@/celulas/visitantesEncaminhados";
import { classeCampo, classeCartao, dataBr, hojeNaIgreja, Lista, MESES, Pagina, Secao } from "@/componentes/ui";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { aniversariantesDoMes } from "@/mensagens/aniversarios";
import { telefoneLegivel } from "@/mensagens/whatsapp";
import { mudarStatusVisitante, registrarAceite } from "./acoes";
import { FormLocal, FormMembro, FormPresenca, VisitanteNaReuniao } from "./Formularios";

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const STATUS = { novo: "Novo", contatado: "Contatado", foi_a_celula: "Foi à célula", proposto_membro: "Proposto a membro", membro: "Membro" } as const;

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ data?: string; salvo?: string }> };

/** Painel do líder: presença, visitantes encaminhados, membros, alertas e dados da célula. */
export default async function PainelCelula({ params, searchParams }: Props) {
  const { id } = await params;
  const { nome, ator, igrejaId } = await exigirSessao();
  if (!pode(ator, "celula:ver", id)) notFound();

  const celula = await db.celula.findFirst({
    where: { id, igrejaId },
    include: { membros: { include: { pessoa: true }, orderBy: { pessoa: { nome: "asc" } } } },
  });
  if (!celula) notFound();

  const hoje = hojeNaIgreja();
  const { data: pedida, salvo } = await searchParams;
  const data = pedida && /^\d{4}-\d{2}-\d{2}$/.test(pedida) && pedida <= hoje ? pedida : ultimoEncontro(hoje, celula.diaSemana);

  const [visitantes, faltas, aniversariantes, encontro] = await Promise.all([
    visitantesEncaminhados(id, db),
    alertasDeFalta({ celulaId: id }, db),
    aniversariantesDoMes(igrejaId, { mes: hoje.slice(0, 7), celulaId: id }, db),
    db.encontro.findUnique({ where: { celulaId_data: { celulaId: id, data: new Date(`${data}T00:00:00Z`) } }, include: { presencas: true } }),
  ]);

  const membros = celula.membros.map((m) => m.pessoa);
  const emAcompanhamento = visitantes.filter((v) => v.status !== "membro");
  const idsMembros = new Set(membros.map((m) => m.id));
  const pessoasPresenca = [
    ...membros.map((m) => ({ id: m.id, nome: m.nome, visitante: false })),
    ...emAcompanhamento.filter((v) => !idsMembros.has(v.pessoaId)).map((v) => ({ id: v.pessoaId, nome: v.nome, visitante: true })),
  ];
  // Quem já tem presença neste encontro (ex.: visitante de outra célula) continua na lista.
  const naLista = new Set(pessoasPresenca.map((p) => p.id));
  const extras = encontro ? await db.pessoa.findMany({ where: { id: { in: encontro.presencas.map((p) => p.pessoaId).filter((id) => !naLista.has(id)) } }, select: { id: true, nome: true } }) : [];
  pessoasPresenca.push(...extras.map((p) => ({ id: p.id, nome: p.nome, visitante: true })));
  const marcados = encontro?.presencas.filter((p) => p.presente).map((p) => p.pessoaId) ?? [];
  const semAceite = membros.filter((m) => !m.consentimentoEm && !m.optOutEm);
  const semEndereco = !celula.cep;

  return (
    <Pagina>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">{celula.nome}</h1>
        <p className="text-sm text-suave">
          Toda {DIAS[celula.diaSemana]} às {celula.horario} · {membros.length} membro(s){celula.bairro ? ` · ${celula.bairro}` : ""}
        </p>
      </header>

      {semEndereco ? (
        <a href="#dados" className="rounded-xl border border-erro/50 bg-cartao p-4 text-sm">
          <b className="text-erro">Falta o endereço da célula.</b>
          <span className="block text-[#c9c9c4]">Sem ele, nenhum visitante é encaminhado para você. Toque para informar.</span>
        </a>
      ) : null}

      <div id="presenca" className="scroll-mt-20">
      <Secao titulo="Presença">
        <FormPresenca
          key={`${data}-${pessoasPresenca.length}-${marcados.length}`}
          celulaId={id} data={data} hoje={hoje} pessoas={pessoasPresenca} marcados={marcados} jaRegistrado={!!encontro}
        />
        <VisitanteNaReuniao celulaId={id} data={data} />
      </Secao>
      </div>

      <div id="visitantes" className="scroll-mt-20">
      <Secao titulo="Visitantes encaminhados" contador={emAcompanhamento.length}>
        <div className={classeCartao}>
          {emAcompanhamento.length === 0 ? (
            <p className="p-4 text-sm text-suave">Nenhum visitante encaminhado no momento.</p>
          ) : (
            <ul className="divide-y divide-linha">
              {emAcompanhamento.map((v) => (
                <li key={v.pessoaId} className="flex flex-col gap-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium">{v.nome}</p>
                      <p className="text-xs text-suave">
                        Encaminhado em {dataBr(v.encaminhadoEm)}{v.distanciaKm !== null ? ` · ${v.distanciaKm.toFixed(1).replace(".", ",")} km` : ""}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${v.status === "novo" ? "bg-erro text-fundo font-bold" : "bg-marca-fundo text-marca-claro"}`}>{STATUS[v.status]}</span>
                  </div>
                  <div className="flex gap-2">
                    <a href={`https://wa.me/55${v.telefone}`} target="_blank" rel="noreferrer" className="grid h-11 shrink-0 place-items-center rounded-lg border border-marca px-3 text-sm font-semibold text-marca">
                      {telefoneLegivel(v.telefone)}
                    </a>
                    <form action={mudarStatusVisitante.bind(null, id)} className="flex min-w-0 flex-1 gap-2">
                      <input type="hidden" name="pessoaId" value={v.pessoaId} />
                      <select name="status" defaultValue={v.status === "novo" ? "contatado" : v.status} aria-label={`Status de ${v.nome}`} className={`${classeCampo} h-11 flex-1 text-sm`}>
                        {passosDoVisitante(ator).map((s) => <option key={s} value={s}>{STATUS[s]}</option>)}
                      </select>
                      <button type="submit" className="h-11 shrink-0 rounded-lg bg-marca px-3 text-sm font-bold text-fundo">OK</button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="text-xs text-suave">Atualize o status em até 72h: depois disso o pastor recebe um alerta.</p>
      </Secao>
      </div>

      {faltas.length > 0 ? (
        <Secao titulo="Faltaram 2 vezes seguidas" contador={faltas.length}>
          <Lista vazio="" itens={faltas.map((f) => ({ chave: f.pessoaId, principal: f.nome, destaque: f.ultimaPresenca ? `última: ${f.ultimaPresenca.split("-").reverse().join("/")}` : "sem presença" }))} />
        </Secao>
      ) : null}

      {aniversariantes.length > 0 ? (
        <Secao titulo={`Aniversariantes de ${MESES[Number(hoje.slice(5, 7)) - 1]}`} contador={aniversariantes.length}>
          <Lista vazio="" itens={aniversariantes.map((a) => ({ chave: a.pessoaId, principal: a.nome, destaque: `dia ${a.dia}` }))} />
        </Secao>
      ) : null}

      <div id="membros" className="scroll-mt-20">
      <Secao titulo="Membros" contador={membros.length}>
        {semAceite.length > 0 ? (
          <div className={classeCartao}>
            <h3 className="border-b border-linha px-4 py-3 text-sm font-semibold">Confirmar autorização de mensagens</h3>
            <p className="px-4 pt-3 text-xs text-suave">Estes membros foram importados e só recebem mensagens depois que você confirmar que autorizaram.</p>
            <ul className="divide-y divide-linha">
              {semAceite.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-2">
                  <span className="truncate text-sm">{m.nome}</span>
                  <form action={registrarAceite.bind(null, id)}>
                    <input type="hidden" name="pessoaId" value={m.id} />
                    <button type="submit" className="h-11 rounded-lg border border-marca px-3 text-sm font-semibold text-marca">Autorizou</button>
                  </form>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {salvo && membros.some((m) => m.id === salvo) ? <p role="status" className="animar-surgir text-sm text-marca-claro">Cadastro de {membros.find((m) => m.id === salvo)?.nome} salvo.</p> : null}
        <Lista
          vazio="Nenhum membro ainda."
          itens={membros.map((m) => ({
            chave: m.id, principal: m.nome, secundario: telefoneLegivel(m.telefone), href: `/celulas/${id}/membros/${m.id}`,
            destaque: !m.cadastroCompletoEm && m.status === "membro" ? <span className="font-semibold text-erro">completar cadastro</span> : m.optOutEm ? "saiu das mensagens" : undefined,
          }))}
        />
        <details className="group">
          <summary className="flex h-12 cursor-pointer list-none items-center justify-center rounded-xl border border-dashed border-borda text-sm font-semibold text-marca-claro">
            + Cadastrar membro
          </summary>
          <div className="mt-3"><FormMembro celulaId={id} /></div>
        </details>
      </Secao>
      </div>

      <div id="dados" className="scroll-mt-20">
        <Secao titulo="Dia, horário e endereço">
          <FormLocal celulaId={id} diaSemana={celula.diaSemana} horario={celula.horario} cep={celula.cep ?? ""} numero={celula.numero ?? ""} />
        </Secao>
      </div>

      <Link href="/" className="text-center text-sm text-suave underline">Voltar ao início</Link>
    </Pagina>
  );
}
