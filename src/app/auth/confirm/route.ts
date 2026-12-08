import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { criarClienteServidor } from "@/lib/supabase/server";
import { destinoDeFalha } from "@/lib/acesso";

/**
 * Destino dos links enviados por e-mail (login e convite).
 * Aceita os dois formatos do Supabase:
 *  - token_hash + type  (modelo de e-mail recomendado; funciona em qualquer navegador)
 *  - code               (fluxo PKCE padrão; funciona no mesmo navegador que pediu o link)
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const next = searchParams.get("next") ?? "/";
  const destino = next.startsWith("/") && !next.startsWith("//") ? next : "/";

  const tokenHash = searchParams.get("token_hash");
  const tipo = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");

  // Link com token_hash: não confirma aqui. Filtros de e-mail corporativo (Outlook, Mimecast…)
  // abrem os links antes da pessoa e gastariam o link de uso único. A confirmação acontece
  // na página seguinte, com um clique no botão, que esses filtros não dão.
  if (tokenHash && tipo) {
    const entrar = new URL("/auth/entrar", origin);
    entrar.searchParams.set("token_hash", tokenHash);
    entrar.searchParams.set("type", tipo);
    entrar.searchParams.set("next", destino);
    return NextResponse.redirect(entrar);
  }

  const supabase = await criarClienteServidor();
  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  }

  return NextResponse.redirect(new URL(ok ? destino : destinoDeFalha(destino), origin));
}
