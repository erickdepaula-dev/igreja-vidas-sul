-- AlterTable
ALTER TABLE "Pessoa" ADD COLUMN     "batizado" BOOLEAN;

-- Quem já tem data de batismo é batizado.
UPDATE "Pessoa" SET "batizado" = true WHERE "batismoEm" IS NOT NULL;
