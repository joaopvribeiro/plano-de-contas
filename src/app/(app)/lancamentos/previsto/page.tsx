import Link from "next/link";
import { Cartao } from "@/components/ui";
import { obterFamiliaAtiva } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarCadastros } from "@/lib/lancamentos/consultas";
import {
  copiasSeguintes,
  type LinhaPrevista,
} from "@/lib/lancamentos/previsto-edicao";
import { mesAtual, mesPadraoNoHorizonte, mesesDoHorizonte } from "@/lib/format";
import type { Classe, Natureza } from "@/lib/dominio";
import { EditorPrevisto, type LinhaEditor } from "./editor";

export const metadata = { title: "Editar previsto · Resolutto Family" };

export default async function PaginaEditarPrevisto({
  searchParams,
}: PageProps<"/lancamentos/previsto">) {
  const { familia } = await obterFamiliaAtiva();
  if (!familia.consultor)
    return (
      <Cartao className="p-6 text-sm text-muted">
        O orçamento previsto é montado pelo seu consultor. Você vê o previsto em
        Lançamentos e no Resumo do orçamento.
      </Cartao>
    );

  const sp = await searchParams;
  const cad = await carregarCadastros(familia.id);
  const meses = mesesDoHorizonte(
    cad.familia.inicio_planejamento,
    cad.familia.meses_horizonte,
  );
  const pedido = typeof sp.mes === "string" ? sp.mes : "";
  const mes = meses.includes(pedido)
    ? pedido
    : mesPadraoNoHorizonte(meses, mesAtual());
  const fim = meses[meses.length - 1];

  const supabase = await criarClienteServidor();
  const [{ data: linhas }, { data: futuros }] = await Promise.all([
    supabase
      .from("lancamentos")
      .select(
        "id, natureza, descricao, valor, conta_id, categoria_id, classe, obs, parcela, grupo_parcela, realizado_id, mes_competencia",
      )
      .eq("familia_id", familia.id)
      .eq("tipo", "Previsto")
      .eq("mes_competencia", mes)
      .order("descricao"),
    supabase
      .from("lancamentos")
      .select(
        "id, mes_competencia, descricao, conta_id, grupo_parcela, realizado_id",
      )
      .eq("familia_id", familia.id)
      .eq("tipo", "Previsto")
      .gt("mes_competencia", mes)
      .lte("mes_competencia", fim)
      .limit(20000),
  ]);
  const seguintes = (futuros ?? []) as LinhaPrevista[];

  const dados: LinhaEditor[] = (linhas ?? []).map((l) => ({
    id: l.id,
    natureza: l.natureza as Natureza,
    descricao: l.descricao,
    valor: Number(l.valor),
    conta_id: l.conta_id,
    categoria_id: l.categoria_id,
    classe: l.classe as Classe | null,
    obs: l.obs,
    parcela: l.parcela,
    realizado: Boolean(l.realizado_id),
    copias: copiasSeguintes(l, mes, fim, seguintes).length,
  }));

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold">Editar o previsto do mês</h2>
        <p className="text-sm text-muted">
          Ajuste as linhas direto na tabela. Em cada linha alterada, escolha se
          a mudança vale também para os meses seguintes (as cópias com a mesma
          descrição e conta). Para ver o efeito no ano, abra o{" "}
          <Link
            href="/lancamentos/orcamento"
            className="font-medium text-brand underline"
          >
            Resumo do orçamento
          </Link>
          .
        </p>
      </div>
      <EditorPrevisto
        key={mes}
        mes={mes}
        meses={meses}
        restantes={meses.filter((m) => m > mes).length}
        linhas={dados}
        contas={cad.contas.map((c) => ({
          id: c.id,
          nome: c.ativa ? c.nome : `${c.nome} (inativa)`,
        }))}
        categorias={cad.categorias
          .filter((c) => !c.arquivada)
          .map((c) => ({ id: c.id, nome: c.nome, classe: c.classe_padrao }))}
      />
    </div>
  );
}
