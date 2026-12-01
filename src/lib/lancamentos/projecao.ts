/**
 * Projeção do orçamento previsto: a partir de um mês já montado, repete cada linha
 * nos meses seguintes do horizonte conforme a regra escolhida. Puro, testado.
 */
import { normalizarDescricao } from "./regras-de-negocio";

export const REPETICOES = ["todos", "unico", "meses", "por_n"] as const;
export type Repeticao = (typeof REPETICOES)[number];

export const ROTULO_REPETICAO: Record<Repeticao, string> = {
  todos: "Todos os meses",
  unico: "Só neste mês",
  meses: "Meses escolhidos",
  por_n: "Pelos próximos N meses",
};

/** Termos de receitas e despesas que não se repetem todo mês. */
const PONTUAIS = ["13", "DECIMO", "FERIAS", "PLR", "BONUS", "BONIFICACAO", "IPVA", "MATRICULA", "RESTITUICAO", "PREMIO"];

export function sugerirRepeticao(descricao: string): Repeticao {
  const palavras = normalizarDescricao(descricao).split(" ");
  return palavras.some((p) => PONTUAIS.includes(p) || /^13O?$/.test(p)) ? "unico" : "todos";
}

export function somarMes(mes: string, n: number) {
  const [a, m] = mes.split("-").map(Number);
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

/** Meses do horizonte depois de `origem`. */
export function mesesSeguintes(origem: string, fimHorizonte: string): string[] {
  const r: string[] = [];
  for (let m = somarMes(origem, 1); m <= fimHorizonte; m = somarMes(m, 1)) r.push(m);
  return r;
}

export type RegraLinha = { repeticao: Repeticao; meses?: string[]; n?: number; valor: number };

export function destinos(regra: RegraLinha, origem: string, fimHorizonte: string): string[] {
  const seguintes = mesesSeguintes(origem, fimHorizonte);
  switch (regra.repeticao) {
    case "todos":
      return seguintes;
    case "unico":
      return [];
    case "meses":
      return seguintes.filter((m) => regra.meses?.includes(m));
    case "por_n":
      return seguintes.slice(0, Math.max(regra.n ?? 0, 0));
  }
}

export type LinhaOrigem = {
  id: string;
  descricao: string;
  valor: number;
  conta_id: string | null;
  categoria_id: string | null;
  classe: string | null;
  natureza: string;
  assinatura: boolean;
  obs: string | null;
  /** Parcela no mês de origem (lida da coluna, da observação ou da descrição). */
  parcela?: Parcela | null;
  grupo_parcela?: string | null;
};

function distancia(de: string, ate: string) {
  const [a1, m1] = de.split("-").map(Number);
  const [a2, m2] = ate.split("-").map(Number);
  return (a2 - a1) * 12 + (m2 - m1);
}

/** Chave para não duplicar: mesmo mês, mesma descrição e mesma conta. */
export const chaveExistente = (mes: string, descricao: string, conta: string | null) => `${mes}|${normalizarDescricao(descricao)}|${conta ?? ""}`;

export function montarProjecao(
  linhas: LinhaOrigem[],
  regras: Map<string, RegraLinha>,
  origem: string,
  fimHorizonte: string,
  existentes: Set<string>,
) {
  const novos: (Omit<LinhaOrigem, "id" | "parcela"> & { mes_competencia: string; parcela: string | null })[] = [];
  let repetidos = 0;
  for (const l of linhas) {
    const regra = regras.get(l.id);
    if (!regra) continue;
    for (const mes of destinos(regra, origem, fimHorizonte)) {
      if (existentes.has(chaveExistente(mes, l.descricao, l.conta_id))) {
        repetidos++;
        continue;
      }
      const { id: _id, parcela, ...resto } = l;
      void _id;
      // Parcelada: numera as seguintes (4/10, 5/10…) e para na última.
      let numero: string | null = null;
      if (parcela) {
        const atual = parcela.atual + distancia(origem, mes);
        if (atual > parcela.total) continue;
        numero = `${atual}/${parcela.total}`;
      }
      novos.push({ ...resto, valor: regra.valor, mes_competencia: mes, parcela: numero });
    }
  }
  return { novos, repetidos };
}

export type Parcela = { atual: number; total: number };

const valida = (atual: number, total: number): Parcela | null =>
  total >= 2 && total <= 120 && atual >= 1 && atual <= total ? { atual, total } : null;

/**
 * Lê o número da parcela de um texto livre (observação ou descrição):
 * "3/10", "03/10", "(3/10)", "parcela 3 de 10", "parc. 3 de 10", "3ª de 10", "3 de 10x",
 * "faltam 7 de 10", "faltam 7 parcelas de 10" (→ 4/10) e "última parcela de 10" (→ 10/10).
 * "Faltam 7 parcelas" sem o total vira 1/8 (o que importa para projetar são as que faltam).
 * Datas ("15/12/2026") e frações maiores que 1 ("12/3") não contam.
 */
export function lerParcela(texto: string | null | undefined): Parcela | null {
  if (!texto) return null;
  const t = texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/(\d)\s*[ªaº°o](?=\s|$)/g, "$1");
  let m = /\b(?:faltam|restam)\s+(\d{1,3})(?:\s+parcelas?)?(?:\s+de\s+(\d{1,3}))?/.exec(t);
  if (m) {
    const faltam = +m[1];
    const total = m[2] ? +m[2] : faltam + 1;
    return valida(total - faltam, total);
  }
  m = /\bultima\s+parcela(?:\s+de\s+(\d{1,3}))?/.exec(t);
  if (m) return m[1] ? valida(+m[1], +m[1]) : null;
  m = /(?:^|[^\d/])(\d{1,3})\s*(?:\/|de)\s*(\d{1,3})x?(?![\d/])/.exec(t);
  if (m) return valida(+m[1], +m[2]);
  return null;
}

/** Repetição sugerida para uma linha parcelada: pelas parcelas que faltam. */
export function sugestaoParcela(p: Parcela): { repeticao: Repeticao; n: number } {
  const faltam = p.total - p.atual;
  return faltam > 0 ? { repeticao: "por_n", n: faltam } : { repeticao: "unico", n: 0 };
}
