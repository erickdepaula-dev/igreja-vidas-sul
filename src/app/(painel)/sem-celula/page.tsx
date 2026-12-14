import { redirect } from "next/navigation";
import { celulasParaVisitante, visitantesSemCelula } from "@/celulas/semCelula";
import { classeCampo, classeCartao, dataBr, Pagina } from "@/componentes/ui";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { telefoneLegivel } from "@/mensagens/whatsapp";
import { encaminhar } from "./acoes";

const km = (d: number | null) => (d === null ? "" : ` · ${d.toFixed(1).replace(".", ",")} km`);

/** Fila "sem célula": o pastor escolhe a célula de quem o sistema não conseguiu encaminhar. */
export default async function SemCelula() {
  const { ator, igrejaId } = await exigirSessao();
  const fila = await visitantesSemCelula(ator, igrejaId, db);
  if (!fila) redirect("/");
  const opcoes = await Promise.all(fila.map((v) => celulasParaVisitante(v.pessoaId, igrejaId, db)));

  return (
    <Pagina>
      <header>
        <h1 className="text-2xl font-bold">Visitantes sem célula</h1>
        <p className="mt-1 text-sm text-suave">
          Não havia célula a até 3 km, ou o endereço não foi encontrado. Escolha a célula: o líder recebe o aviso no WhatsApp e tem 72h para dar retorno.
        </p>
      </header>

      {fila.length === 0 ? (
        <p className={`${classeCartao} p-4 text-sm text-suave`}>Ninguém na fila. Todos os visitantes foram encaminhados. 🙌</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {fila.map((v, i) => {
            const celulas = opcoes[i] ?? [];
            return (
              <li key={v.pessoaId} className={`${classeCartao} flex flex-col gap-3 p-4`}>
                <div>
                  <p className="font-semibold">{v.nome}</p>
                  <p className="text-xs text-suave">
                    {telefoneLegivel(v.telefone)} · {v.semEndereco ? "endereço não localizado" : [v.bairro, v.cidade].filter(Boolean).join(", ")} · desde {dataBr(v.desde)}
                  </p>
                </div>
                {celulas.length === 0 ? (
                  <p className="text-sm text-erro">Nenhuma célula cadastrada ainda. Convide líderes em Líderes e células.</p>
                ) : (
                  <form action={encaminhar.bind(null, v.pessoaId)} className="flex gap-2">
                    <select name="celulaId" required defaultValue="" aria-label={`Célula para ${v.nome}`} className={`${classeCampo} min-w-0 flex-1 text-sm`}>
                      <option value="" disabled>Escolha a célula…</option>
                      {celulas.map((c) => (
                        <option key={c.id} value={c.id}>{c.nome} · {c.lider}{c.bairro ? ` · ${c.bairro}` : ""}{km(c.distanciaKm)}</option>
                      ))}
                    </select>
                    <button type="submit" className="h-12 shrink-0 rounded-[10px] bg-marca px-4 text-sm font-bold text-fundo">Encaminhar</button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Pagina>
  );
}
