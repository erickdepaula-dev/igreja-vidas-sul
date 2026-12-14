import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/** Checagem otimista: sem cookie de sessão, vai para o login. A verificação real é no servidor. */
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) return NextResponse.redirect(new URL("/entrar", request.url));
  return NextResponse.next();
}

export const config = {
  // Tudo, menos login, cadastro público, API de auth e arquivos estáticos.
  matcher: ["/((?!entrar|cadastro|convite|api/auth|api/whatsapp|_next/static|_next/image|favicon.ico).*)"],
};
