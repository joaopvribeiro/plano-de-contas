import { Cartao, Marca } from "@/components/ui";
import { confirmarAcesso } from "@/app/actions/auth";
import { destinoInterno } from "@/lib/acesso";

export const metadata = { title: "Entrar · Resolutto Family" };

/** Passo de confirmação dos links de e-mail: só um clique da pessoa usa o link. */
export default async function PaginaEntrar({ searchParams }: PageProps<"/auth/entrar">) {
  const sp = await searchParams;
  const token = typeof sp.token_hash === "string" ? sp.token_hash : "";
  const tipo = typeof sp.type === "string" ? sp.type : "";
  const next = destinoInterno(typeof sp.next === "string" ? sp.next : "/");
  const convite = next.startsWith("/convite/");

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <Marca className="text-2xl" />
        </div>
        <Cartao className="p-6 text-center">
          <h1 className="text-lg font-bold text-navy">{convite ? "Abrir o convite" : "Entrar na Resolutto Family"}</h1>
          <p className="mt-2 text-sm text-muted">Confirme para continuar. Este link vale uma vez.</p>
          <form action={confirmarAcesso} className="mt-5">
            <input type="hidden" name="token_hash" value={token} />
            <input type="hidden" name="type" value={tipo} />
            <input type="hidden" name="next" value={next} />
            <button
              type="submit"
              className="h-11 w-full rounded-lg bg-brand px-4 text-sm font-semibold text-brand-contrast hover:bg-brand-mid disabled:opacity-60"
              disabled={!token || !tipo}
            >
              Continuar
            </button>
          </form>
        </Cartao>
      </div>
    </main>
  );
}
