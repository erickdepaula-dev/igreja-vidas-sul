
-- CreateTable
CREATE TABLE "ConfiguracaoWhatsApp" (
    "id" TEXT NOT NULL,
    "igrejaId" TEXT NOT NULL,
    "evolutionUrl" TEXT NOT NULL,
    "evolutionChave" TEXT NOT NULL,
    "instancia" TEXT NOT NULL,
    "webhookToken" TEXT NOT NULL,
    "conectado" BOOLEAN NOT NULL DEFAULT false,
    "numero" TEXT,
    "enviosAtivos" BOOLEAN NOT NULL DEFAULT true,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConfiguracaoWhatsApp_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ConfiguracaoWhatsApp_igrejaId_key" ON "ConfiguracaoWhatsApp"("igrejaId");

-- CreateIndex
CREATE UNIQUE INDEX "ConfiguracaoWhatsApp_webhookToken_key" ON "ConfiguracaoWhatsApp"("webhookToken");

-- AddForeignKey
ALTER TABLE "ConfiguracaoWhatsApp" ADD CONSTRAINT "ConfiguracaoWhatsApp_igrejaId_fkey" FOREIGN KEY ("igrejaId") REFERENCES "Igreja"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

