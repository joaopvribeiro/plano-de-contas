import "server-only";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Classe } from "@/lib/dominio";
import type { LancamentoOrcamento } from "@/lib/orcamento";

/** Previstos do período (em páginas de 1000), categorias, metas e o horizonte da família. */
export async function carregarOrcamento(familiaId: string, de: string, ate: string) {
  const supabase = await criarClienteServidor();
  const lancamentos: LancamentoOrcamento[] = [];
  for (let i = 0; i < 20000; i += 1000) {
    const { data } = await supabase
      .from("lancamentos")
      .select("natureza, classe, categoria_id, valor, estorno, descricao, mes_competencia")
      .eq("familia_id", familiaId)
      .eq("tipo", "Previsto")
      .gte("mes_competencia", de)
      .lte("mes_competencia", ate)
      .neq("natureza", "transferencia")
      .order("id")
      .range(i, i + 999);
    lancamentos.push(...((data ?? []).map((l) => ({ ...l, valor: Number(l.valor) })) as LancamentoOrcamento[]));
    if (!data || data.length < 1000) break;
  }
  const [{ data: categorias }, { data: metas }] = await Promise.all([
    supabase.from("categorias").select("id, nome").eq("familia_id", familiaId),
    supabase.from("metas_classe").select("classe, percentual_max_receita").eq("familia_id", familiaId),
  ]);
  const metasPorClasse: Partial<Record<Classe, number>> = {};
  for (const m of metas ?? []) metasPorClasse[m.classe as Classe] = Number(m.percentual_max_receita);
  return { lancamentos, categorias: categorias ?? [], metas: metasPorClasse };
}

export async function horizonteDaFamilia(familiaId: string): Promise<{ inicio: string; meses: number } | null> {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("familias").select("inicio_planejamento, meses_horizonte").eq("id", familiaId).maybeSingle();
  return data ? { inicio: data.inicio_planejamento as string, meses: data.meses_horizonte as number } : null;
}
