import Link from "next/link";
import type { ReactNode } from "react";
import type { ResumoCelula } from "@/celulas/resumoDoLider";
import { classeCartao, MESES } from "@/componentes/ui";
import { telefoneLegivel } from "@/mensagens/whatsapp";

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

function quando(iso: string, hoje: string, horario: string) {
  if (iso === hoje) return `Hoje às ${horario}`;
  const d = new Date(`${iso}T00:00:00Z`);
  const amanha = new Date(`${hoje}T00:00:00Z`);
  amanha.setUTCDate(amanha.getUTCDate() + 1);
  if (d.getTime() === amanha.getTime()) return `Amanhã às ${horario}`;
  return `${DIAS[d.getUTCDay()]}, ${diaMes(iso)} às ${horario}`;
}

type Tarefa = { chave: string; href: string; titulo: string; dica: string; urgente?: boolean };

function Item({ href, titulo, dica, urgente }: Omit<Tarefa, "chave">) {
  return (
    <Link href={href} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-fundo/40">
      <span className={`size-2 shrink-0 rounded-full ${urgente ? "bg-erro" : "bg-marca"}`} aria-hidden="true" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-semibold">{titulo}</span>
        <span className="text-xs text-suave">{dica}</span>
      </span>
      <span aria-hidden="true" className="text-suave">›</span>
    </Link>
  );
}

function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="px-1 text-xs font-semibold tracking-wide text-suave uppercase">{titulo}</h3>
      <div className={classeCartao}>{children}</div>
    </div>
  );
}

/** Início do líder: o que fazer em cada célula que ele lidera. */
export function LiderInicio({ nome, hoje, celulas }: { nome: string; hoje: string; celulas: ResumoCelula[] }) {
  const mes = MESES[Number(hoje.slice(5, 7)) - 1];
  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Olá, {nome.split(" ")[0]}</h1>
        <p className="text-sm text-suave">Veja o que precisa da sua atenção nas suas células.</p>
      </header>

      {celulas.map((c) => {
        const base = `/celulas/${c.id}`;
        const tarefas: Tarefa[] = [
          ...(c.semEndereco ? [{ chave: "end", href: `${base}#dados`, titulo: "Informar o endereço da célula", dica: "Sem ele, nenhum visitante é encaminhado para você", urgente: true }] : []),
          ...(c.presencaPendente ? [{ chave: "pres", href: `${base}?data=${c.presencaPendente}#presenca`, titulo: `Lançar a presença de ${diaMes(c.presencaPendente)}`, dica: `${c.membros} membro(s) para marcar`, urgente: true }] : []),
          ...(c.visitantesNovos.length ? [{
            chave: "vis", href: `${base}#visitantes`,
            titulo: `Dar retorno a ${c.visitantesNovos.length} visitante(s) novo(s)`,
            dica: "Fale com eles e atualize o status em até 72h",
            urgente: c.visitantesNovos.some((v) => v.horasRestantes <= 24),
          }] : []),
          ...(c.faltas.length ? [{ chave: "faltas", href: `${base}#membros`, titulo: `${c.faltas.length} membro(s) faltaram 2 vezes seguidas`, dica: c.faltas.map((f) => f.nome).join(", ") }] : []),
          ...(c.cadastrosPendentes.length ? [{
            chave: "cadastro",
            href: c.cadastrosPendentes.length === 1 ? `${base}/membros/${c.cadastrosPendentes[0]?.id}` : `${base}#membros`,
            titulo: c.cadastrosPendentes.length === 1 ? `Completar o cadastro de ${c.cadastrosPendentes[0]?.nome}` : `Completar o cadastro de ${c.cadastrosPendentes.length} membros`,
            dica: "Data de nascimento e cônjuge",
          }] : []),
          ...(c.semAceite ? [{ chave: "aceite", href: `${base}#membros`, titulo: `Confirmar autorização de ${c.semAceite} membro(s)`, dica: "Só recebem mensagens depois do seu aceite" }] : []),
        ];

        return (
          <section key={c.id} className="flex flex-col gap-4" aria-labelledby={`celula-${c.id}`}>
            <Link href={base} className={`${classeCartao} flex items-center gap-3 p-4 hover:border-marca-borda`}>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span id={`celula-${c.id}`} className="font-titulo text-lg tracking-wide text-marca-claro">{c.nome}</span>
                <span className="text-sm">Próximo encontro: <b>{quando(c.proximoEncontro, hoje, c.horario)}</b></span>
                <span className="text-xs text-suave">{c.membros} membro(s) · {c.emAcompanhamento} visitante(s) em acompanhamento</span>
              </span>
              <span aria-hidden="true" className="text-suave">›</span>
            </Link>

            <Bloco titulo="Para fazer">
              {tarefas.length === 0 ? (
                <p className="p-4 text-sm text-suave">Tudo em dia. 🙌</p>
              ) : (
                <div className="divide-y divide-linha">{tarefas.map(({ chave, ...t }) => <Item key={chave} {...t} />)}</div>
              )}
            </Bloco>

            {c.visitantesNovos.length > 0 ? (
              <Bloco titulo="Visitantes aguardando contato">
                <ul className="divide-y divide-linha">
                  {c.visitantesNovos.map((v) => (
                    <li key={v.pessoaId} className="flex items-center gap-3 px-4 py-3">
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-medium">{v.nome}</span>
                        <span className={`text-xs ${v.horasRestantes <= 24 ? "font-semibold text-erro" : "text-suave"}`}>
                          {v.horasRestantes > 0 ? `${v.horasRestantes}h para dar retorno` : "Prazo vencido: o pastor foi avisado"}
                        </span>
                      </span>
                      <a href={`https://wa.me/55${v.telefone}`} target="_blank" rel="noreferrer" className="grid h-11 shrink-0 place-items-center rounded-lg border border-marca px-3 text-sm font-semibold text-marca" aria-label={`Chamar ${v.nome} no WhatsApp`}>
                        {telefoneLegivel(v.telefone)}
                      </a>
                    </li>
                  ))}
                </ul>
              </Bloco>
            ) : null}

            {c.aniversariantes.length > 0 ? (
              <Bloco titulo={`Aniversariantes de ${mes}`}>
                <ul className="divide-y divide-linha">
                  {c.aniversariantes.map((a) => {
                    const ehHoje = a.dia === Number(hoje.slice(8, 10));
                    return (
                      <li key={a.pessoaId} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                        <span className="truncate">{a.nome}</span>
                        <span className={ehHoje ? "font-bold text-marca-claro" : "text-suave"}>{ehHoje ? "hoje 🎉" : `dia ${a.dia}`}</span>
                      </li>
                    );
                  })}
                </ul>
              </Bloco>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
