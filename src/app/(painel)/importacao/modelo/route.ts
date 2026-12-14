import { pode } from "@/acesso/pode";
import { exigirSessao } from "@/lib/servidor";

const COLUNAS_MODELO = ["Nome", "Telefone", "Célula", "Nascimento", "Membro desde"];

/**
 * Planilha modelo (CSV com ; e BOM, que o Excel abre com acentos certos).
 * Só o cabeçalho: linhas de exemplo seriam importadas por engano.
 */
export async function GET() {
  const { ator } = await exigirSessao();
  if (!pode(ator, "importacao:executar")) return new Response("Sem permissão", { status: 403 });
  return new Response(`\uFEFF${COLUNAS_MODELO.join(";")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="modelo-importacao-membros.csv"',
    },
  });
}
