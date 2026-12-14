import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { URL_TESTE } from "./globalSetup";

export const dbTeste = new PrismaClient({ adapter: new PrismaPg({ connectionString: URL_TESTE }) });

export async function limparBanco() {
  await dbTeste.$executeRawUnsafe('TRUNCATE "MensagemConversa", "Conversa", "ConfiguracaoIA", "ConfiguracaoWhatsApp", "Sessao", "Conta", "Verificacao", "AvisoEnvio", "Aviso", "ConviteLider", "LancamentoFinanceiro", "Presenca", "Encontro", "CelulaMembro", "AuditoriaPermissao", "CelulaLider", "UsuarioPapel", "Usuario", "MensagemEnviada", "Encaminhamento", "MensagemModelo", "Visita", "Pessoa", "Celula", "Igreja" CASCADE');
}
