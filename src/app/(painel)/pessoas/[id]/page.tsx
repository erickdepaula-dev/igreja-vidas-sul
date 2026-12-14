import Link from "next/link";
import { notFound } from "next/navigation";
import { classeCartao, dataBr, dataHoraBr, Lista, Pagina, Secao } from "@/componentes/ui";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { telefoneLegivel } from "@/mensagens/whatsapp";
import { fichaPessoa } from "@/pessoas/pessoas";
import { ROTULO_STATUS } from "@/pessoas/rotulos";
import { FormPessoa } from "./FormPessoa";

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const MENSAGEM = { boas_vindas: "Boas-vindas", aviso_lider: "Aviso ao líder", parabens: "Parabéns", rodape: "Rodapé" } as const;

type Props = { params: Promise<{ id: string }> };

/** Ficha da pessoa: dados, célula, frequência, visitas e mensagens. */
export default async function FichaPessoa({ params }: Props) {
  const { id } = await params;
  const { ator, igrejaId } = await exigirSessao();
  const [ficha, celulas, pessoas] = await Promise.all([
    fichaPessoa(ator, igrejaId, id, db),
    db.celula.findMany({ where: { igrejaId }, orderBy: { nome: "asc" }, select: { id: true, nome: true, liderNome: true } }),
    db.pessoa.findMany({ where: { igrejaId, id: { not: id } }, orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
  ]);
  if (!ficha) notFound();
  const { pessoa: p, celula, frequencia: f, presencas } = ficha;
  const nasc = p.dataNascimento ? dataBr(p.dataNascimento) : "";

  return (
    <Pagina largura="3xl">
      <Link href="/pessoas" className="-mb-3 text-sm text-suave underline">‹ Membros e visitantes</Link>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">{p.nome}</h1>
        <p className="text-sm text-suave">
          {ROTULO_STATUS[p.status]} · {telefoneLegivel(p.telefone)}
          {p.membroDesde ? ` · membro desde ${dataBr(p.membroDesde)}` : ""}
          {nasc ? ` · nasceu em ${nasc}` : ""}
        </p>
        <p className="text-sm text-suave">
          Cônjuge:{" "}
          {p.conjuge ? <Link href={`/pessoas/${p.conjuge.id}`} className="text-marca-claro underline">{p.conjuge.nome}</Link> : p.conjugeNome ? <span className="text-texto">{p.conjugeNome}</span> : "não informado"}
          {" · "}Batizado: {p.batizado === null ? "não informado" : <span className="text-texto">{p.batizado ? `sim${p.batismoEm ? ` (${dataBr(p.batismoEm)})` : ""}` : "não"}</span>}
        </p>
        <div className="mt-1 flex flex-wrap gap-2 text-xs">
          {p.status === "membro" && !p.cadastroCompletoEm ? <span className="rounded-full bg-linha px-2 py-0.5 text-suave">Cadastro por completar pelo líder</span> : null}
          {p.optOutEm ? <span className="rounded-full bg-erro/20 px-2 py-0.5 text-erro">Saiu das mensagens em {dataBr(p.optOutEm)}</span> : null}
          {!p.consentimentoEm ? <span className="rounded-full bg-linha px-2 py-0.5 text-suave">Sem autorização de mensagens</span> : null}
          <a href={`https://wa.me/55${p.telefone}`} target="_blank" rel="noreferrer" className="rounded-full border border-marca px-2 py-0.5 text-marca">Abrir WhatsApp</a>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Numero rotulo="Célula" valor={celula ? celula.nome : "Sem célula"} detalhe={celula ? `${celula.liderNome} · ${DIAS[celula.diaSemana]} ${celula.horario}` : undefined} href={celula ? `/celulas/${celula.id}` : undefined} />
        <Numero rotulo={`Presença (últimos ${f?.registrados ?? 0})`} valor={f && f.registrados ? `${f.presentes}/${f.registrados}` : "—"} />
        <Numero rotulo="Faltas seguidas" valor={f ? String(f.faltasSeguidas) : "—"} alerta={(f?.faltasSeguidas ?? 0) >= 2} />
        <Numero rotulo="Última presença" valor={f?.ultimaPresenca ? dataBr(f.ultimaPresenca) : "—"} />
      </div>

      <Secao titulo="Dados">
        <FormPessoa
          pessoaId={p.id}
          nome={p.nome}
          telefone={telefoneLegivel(p.telefone)}
          nascimento={nasc}
          celulaId={celula?.id ?? ""}
          status={p.status}
          celulas={celulas.map((c) => ({ id: c.id, nome: c.nome, lider: c.liderNome }))}
          status_opcoes={Object.entries(ROTULO_STATUS)}
          batizado={p.batizado === null ? "" : p.batizado ? "sim" : "nao"}
          batismo={p.batismoEm ? dataBr(p.batismoEm) : ""}
          conjuge={{ tipo: p.conjugeId ? "pessoa" : p.conjugeNome ? "nome" : "nenhum", id: p.conjugeId ?? "", nome: p.conjugeNome ?? "" }}
          pessoas={pessoas}
        />
      </Secao>

      <Secao titulo="Presenças na célula" contador={presencas.length}>
        <Lista
          vazio="Nenhuma presença registrada ainda."
          itens={presencas.map((x) => ({
            chave: `${x.data.toISOString()}-${x.celula}`,
            principal: dataBr(x.data),
            secundario: x.celula,
            destaque: x.presente ? <span className="text-marca-claro">presente</span> : <span className="text-erro">faltou</span>,
          }))}
        />
      </Secao>

      <div className="grid gap-6 sm:grid-cols-2">
        <Secao titulo="Visitas ao culto" contador={p.visitas.length}>
          <Lista vazio="Nenhuma visita registrada." itens={p.visitas.map((v) => ({ chave: v.id, principal: dataHoraBr(v.em) }))} />
        </Secao>
        <Secao titulo="Mensagens automáticas">
          <Lista
            vazio="Nenhuma mensagem enviada."
            itens={p.envios.map((e) => ({ chave: e.id, principal: MENSAGEM[e.chave], secundario: e.referencia || undefined, destaque: dataHoraBr(e.enviadaEm) }))}
          />
        </Secao>
      </div>

      {p.encaminhamento ? (
        <p className={`${classeCartao} p-4 text-sm text-[#c9c9c4]`}>
          Encaminhamento: {p.encaminhamento.celula ? `${p.encaminhamento.celula.nome} em ${dataBr(p.encaminhamento.criadoEm)}` : "aguardando o pastor indicar a célula"}
          {p.encaminhamento.canceladoEm ? " (cancelado: pediu para sair)" : ""}
        </p>
      ) : null}
    </Pagina>
  );
}

function Numero({ rotulo, valor, detalhe, alerta, href }: { rotulo: string; valor: string; detalhe?: string; alerta?: boolean; href?: string }) {
  const corpo = (
    <>
      <span className="text-xs text-suave">{rotulo}</span>
      <span className={`truncate text-lg font-semibold ${alerta ? "text-erro" : ""}`}>{valor}</span>
      {detalhe ? <span className="truncate text-xs text-suave">{detalhe}</span> : null}
    </>
  );
  const classe = `${classeCartao} flex min-w-0 flex-col gap-1 p-4`;
  return href ? <Link href={href} className={`${classe} hover:border-marca-borda`}>{corpo}</Link> : <div className={classe}>{corpo}</div>;
}
