import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const globalParaPrisma = globalThis as unknown as { prisma?: PrismaClient };

/** Um único PrismaClient por processo (o hot reload do Next recriaria conexões). */
export const db =
  globalParaPrisma.prisma ??
  new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL ?? "" }) });

if (process.env.NODE_ENV !== "production") globalParaPrisma.prisma = db;
