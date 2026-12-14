"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { obterAuth } from "@/lib/servidor";

export async function sair() {
  await obterAuth().api.signOut({ headers: await headers() });
  redirect("/entrar");
}
