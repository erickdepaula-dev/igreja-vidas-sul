-- AlterTable
ALTER TABLE "Pessoa" ADD COLUMN     "batismoEm" DATE,
ADD COLUMN     "cadastroCompletoEm" TIMESTAMP(3),
ADD COLUMN     "conjugeId" TEXT,
ADD COLUMN     "conjugeNome" TEXT;

-- AddForeignKey
ALTER TABLE "Pessoa" ADD CONSTRAINT "Pessoa_conjugeId_fkey" FOREIGN KEY ("conjugeId") REFERENCES "Pessoa"("id") ON DELETE SET NULL ON UPDATE CASCADE;
