import { execSync } from "node:child_process";

export const URL_TESTE = "postgresql://teste:teste@localhost:5433/vidas_sul_teste";

// Sincroniza o schema SOMENTE no Postgres descartável de teste (docker-compose.test.yml).
export default function setup() {
  const url = new URL(URL_TESTE);
  if (url.hostname !== "localhost" || url.port !== "5433") throw new Error("Banco de teste inválido");
  execSync("npx prisma db push", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: URL_TESTE },
  });
}
