import { redirect } from "next/navigation";
import { dataHoraBr, Lista, Pagina, Secao } from "@/componentes/ui";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { marcarSaidasComoVistas, saidas } from "@/pastor/saidas";

/** Quem respondeu SAIR. Abrir a tela marca todas como vistas (as novas aparecem destacadas só desta vez). */
export default async function Saidas() {
  const { nome, ator, igrejaId } = await exigirSessao();
  const r = await saidas(ator, igrejaId, db);
  if (!r.ok) redirect("/");
  if (r.novas > 0) await marcarSaidasComoVistas(ator, igrejaId, db);

  return (
    <Pagina subtitulo={`${nome} · Saídas`}>
      <h1 className="text-2xl font-bold">Saídas</h1>
      <p className="-mt-3 text-sm text-suave">Pessoas que responderam SAIR no WhatsApp e não recebem mais mensagens automáticas.</p>
      <Secao titulo="Novas" contador={r.novas}>
        <Lista
          vazio="Nenhuma saída nova."
          itens={r.lista.filter((s) => s.nova).map((s) => ({ chave: s.pessoaId, principal: s.nome, secundario: `${s.telefone} · ${s.celula ?? "sem célula"}`, destaque: dataHoraBr(s.em) }))}
        />
      </Secao>
      <Secao titulo="Anteriores">
        <Lista
          vazio="Nenhuma saída anterior."
          itens={r.lista.filter((s) => !s.nova).map((s) => ({ chave: s.pessoaId, principal: s.nome, secundario: `${s.telefone} · ${s.celula ?? "sem célula"}`, destaque: dataHoraBr(s.em) }))}
        />
      </Secao>
    </Pagina>
  );
}
