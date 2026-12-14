import { redirect } from "next/navigation";
import { pode } from "@/acesso/pode";
import { Pagina } from "@/componentes/ui";
import type { ChaveModelo } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { exigirSessao } from "@/lib/servidor";
import { LIMITE_BOAS_VINDAS_MS } from "@/mensagens/despachante";
import { MODELOS_PADRAO, VARIAVEIS_MODELO } from "@/mensagens/modelosPadrao";
import { verificarConexao } from "./acoes";
import { Conexao, Envios, FormServidor, Textos } from "./PainelWhatsApp";

const TITULOS: Record<ChaveModelo, string> = {
  boas_vindas: "Boas-vindas ao visitante",
  aviso_lider: "Aviso ao líder (novo visitante perto da célula)",
  parabens: "Parabéns de aniversário",
  rodape: "Rodapé (vai no fim de toda mensagem para membros e visitantes)",
};

/** Visitantes que ainda vão receber boas-vindas (dentro do prazo de 7 dias). */
function boasVindasNaFila(igrejaId: string) {
  return db.pessoa.count({
    where: {
      igrejaId, consentimentoEm: { not: null }, optOutEm: null, envios: { none: { chave: "boas_vindas" } },
      visitas: { some: { em: { gte: new Date(Date.now() - LIMITE_BOAS_VINDAS_MS) } } },
    },
  });
}

/** Aba WhatsApp (só o pastor): conexão, envios automáticos e textos, sem mexer em código. */
export default async function WhatsApp() {
  const { ator, igrejaId } = await exigirSessao();
  if (!pode(ator, "dashboard:ver")) redirect("/");

  const [config, modelos, status, boasVindas, avisos] = await Promise.all([
    db.configuracaoWhatsApp.findUnique({ where: { igrejaId } }),
    db.mensagemModelo.findMany({ where: { igrejaId } }),
    verificarConexao(false),
    boasVindasNaFila(igrejaId),
    db.avisoEnvio.count({ where: { status: "pendente", aviso: { igrejaId } } }),
  ]);

  const chaves = Object.keys(MODELOS_PADRAO) as ChaveModelo[];

  return (
    <Pagina largura="3xl">
      <header>
        <h1 className="text-2xl font-bold">WhatsApp</h1>
        <p className="mt-1 text-sm text-suave">Conecte o número da igreja e ajuste as mensagens automáticas.</p>
      </header>
      <FormServidor url={config?.evolutionUrl ?? ""} chaveFinal={config ? config.evolutionChave.slice(-4) : null} />
      <Conexao inicial={status} />
      {config ? (
        <Envios ativos={config.enviosAtivos} conectado={status.status === "conectado"} fila={{ boasVindas, avisos }} />
      ) : null}
      <Textos
        modelos={chaves.map((chave) => ({
          chave,
          titulo: TITULOS[chave],
          texto: modelos.find((m) => m.chave === chave)?.texto ?? MODELOS_PADRAO[chave],
          variaveis: VARIAVEIS_MODELO[chave],
          padrao: MODELOS_PADRAO[chave],
        }))}
      />
    </Pagina>
  );
}
