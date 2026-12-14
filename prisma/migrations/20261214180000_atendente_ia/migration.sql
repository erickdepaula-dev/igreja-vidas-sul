
-- CreateEnum
CREATE TYPE "ProvedorIA" AS ENUM ('anthropic', 'deepseek');

-- CreateEnum
CREATE TYPE "ModoConversa" AS ENUM ('ia', 'humano');

-- CreateEnum
CREATE TYPE "AutorMensagem" AS ENUM ('contato', 'ia', 'equipe');

-- CreateTable
CREATE TABLE "ConfiguracaoIA" (
    "id" TEXT NOT NULL,
    "igrejaId" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT false,
    "provedor" "ProvedorIA" NOT NULL DEFAULT 'anthropic',
    "chaveApi" TEXT,
    "modelo" TEXT,
    "nomeAtendente" TEXT NOT NULL DEFAULT 'Assistente da Vidas Sul',
    "instrucoes" TEXT NOT NULL DEFAULT '',
    "palavrasHumano" TEXT[] DEFAULT ARRAY['pastor', 'atendente', 'pessoa', 'humano']::TEXT[],
    "mensagemTransferencia" TEXT NOT NULL DEFAULT 'Certo! Vou chamar alguém da nossa equipe para falar com você. Aguarde um pouquinho. 🙏',
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConfiguracaoIA_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Conversa" (
    "id" TEXT NOT NULL,
    "igrejaId" TEXT NOT NULL,
    "telefone" TEXT NOT NULL,
    "nomeContato" TEXT,
    "modo" "ModoConversa" NOT NULL DEFAULT 'ia',
    "naoLida" BOOLEAN NOT NULL DEFAULT false,
    "atualizadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Conversa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MensagemConversa" (
    "id" TEXT NOT NULL,
    "conversaId" TEXT NOT NULL,
    "autor" "AutorMensagem" NOT NULL,
    "texto" TEXT NOT NULL,
    "em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MensagemConversa_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ConfiguracaoIA_igrejaId_key" ON "ConfiguracaoIA"("igrejaId");

-- CreateIndex
CREATE INDEX "Conversa_igrejaId_atualizadaEm_idx" ON "Conversa"("igrejaId", "atualizadaEm");

-- CreateIndex
CREATE UNIQUE INDEX "Conversa_igrejaId_telefone_key" ON "Conversa"("igrejaId", "telefone");

-- CreateIndex
CREATE INDEX "MensagemConversa_conversaId_em_idx" ON "MensagemConversa"("conversaId", "em");

-- AddForeignKey
ALTER TABLE "ConfiguracaoIA" ADD CONSTRAINT "ConfiguracaoIA_igrejaId_fkey" FOREIGN KEY ("igrejaId") REFERENCES "Igreja"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversa" ADD CONSTRAINT "Conversa_igrejaId_fkey" FOREIGN KEY ("igrejaId") REFERENCES "Igreja"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MensagemConversa" ADD CONSTRAINT "MensagemConversa_conversaId_fkey" FOREIGN KEY ("conversaId") REFERENCES "Conversa"("id") ON DELETE CASCADE ON UPDATE CASCADE;

