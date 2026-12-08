/** Para onde mandar quem abriu um link de acesso que já foi usado ou expirou. */
export function destinoDeFalha(destino: string): string {
  // Link de convite: volta para a página do convite, que oferece um novo link (e o login com senha).
  if (/^\/convite\/[0-9a-f-]{36}$/i.test(destino)) return `${destino}?link=usado`;
  return `/login?erro=link&next=${encodeURIComponent(destino)}`;
}

/** Só caminhos internos, para não virar redirecionamento aberto. */
export function destinoInterno(next: string | null | undefined): string {
  const n = next ?? "/";
  return n.startsWith("/") && !n.startsWith("//") ? n : "/";
}

const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

/** Senha provisória legível (sem 0/O, 1/l/I): "Kp7m-Qx2w-Rt9a". 3 blocos de 4 = ~70 bits. */
export function gerarSenhaProvisoria(aleatorio: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const bytes = aleatorio(12);
  const letras = [...bytes].map((b) => ALFABETO[b % ALFABETO.length]);
  return [letras.slice(0, 4), letras.slice(4, 8), letras.slice(8, 12)].map((g) => g.join("")).join("-");
}
