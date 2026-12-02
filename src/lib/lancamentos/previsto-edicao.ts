/**
 * Edição do orçamento previsto de um mês, com a opção de levar a mudança para
 * os meses seguintes. Puro, testado em previsto-edicao.test.ts.
 *
 * "Cópia" de uma linha num mês seguinte = previsto ainda não realizado com a mesma
 * descrição (sem acento, caixa e número da parcela) e a mesma conta. Linha parcelada
 * com grupo: as cópias são as outras parcelas do mesmo grupo.
 */
import { normalizarDescricao } from "@/lib/lancamentos/regras-de-negocio";
import type { Classe } from "@/lib/dominio";

export type LinhaPrevista = {
  id: string;
  mes_competencia: string;
  descricao: string;
  conta_id: string | null;
  grupo_parcela: string | null;
  realizado_id: string | null;
};

const semParcela = (d: string) => d.replace(/\s*\(?\d{1,3}\s*\/\s*\d{1,3}\)?\s*$/, "").trim();
export const chaveItem = (descricao: string, conta: string | null) => `${normalizarDescricao(semParcela(descricao))}|${conta ?? ""}`;

/** Ids das cópias da linha nos meses depois de `mes` (até `fim`), sem as já realizadas. */
export function copiasSeguintes(original: Pick<LinhaPrevista, "id" | "descricao" | "conta_id" | "grupo_parcela">, mes: string, fim: string, futuros: LinhaPrevista[]): string[] {
  const chave = chaveItem(original.descricao, original.conta_id);
  return futuros
    .filter(
      (f) =>
        f.id !== original.id &&
        f.mes_competencia > mes &&
        f.mes_competencia <= fim &&
        !f.realizado_id &&
        (original.grupo_parcela ? f.grupo_parcela === original.grupo_parcela : !f.grupo_parcela && chaveItem(f.descricao, f.conta_id) === chave),
    )
    .map((f) => f.id);
}

export type Totais = { receitas: number; despesas: number; saldo: number; investimentos: number };

/** Totais do mês como na DFC (estorno não entra aqui: o previsto não tem estorno). */
export function totaisPrevisto(linhas: { natureza: string; classe: Classe | null; valor: number }[]): Totais {
  let receitas = 0;
  let despesas = 0;
  let investimentos = 0;
  for (const l of linhas) {
    if (l.natureza === "fluxo" && l.classe === "Receita") receitas += l.valor;
    else if (l.natureza === "fluxo" && l.classe) despesas += l.valor;
    else if (l.natureza === "aporte") investimentos -= l.valor;
    else if (l.natureza === "resgate") investimentos += l.valor;
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return { receitas: r2(receitas), despesas: r2(despesas), saldo: r2(receitas - despesas), investimentos: r2(investimentos) };
}
