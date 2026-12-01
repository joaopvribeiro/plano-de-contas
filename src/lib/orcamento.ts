/**
 * Resumo do orçamento previsto de um período (um mês ou vários): onde o dinheiro
 * planejado entra e sai, por classe, categoria e item. Puro, testado em orcamento.test.ts.
 *
 * Mesmas regras da DFC: receita e despesa = natureza fluxo com classe; estorno subtrai;
 * aporte e resgate são investimentos (fora das despesas); transferência fica de fora.
 */
import { CLASSES_DESPESA, type Classe } from "@/lib/dominio";
import { statusDaMeta, type StatusMeta } from "@/lib/dfc";
import { normalizarDescricao } from "@/lib/lancamentos/regras-de-negocio";

type ClasseDespesa = (typeof CLASSES_DESPESA)[number];

export type LancamentoOrcamento = {
  natureza: string;
  classe: Classe | null;
  categoria_id: string | null;
  valor: number;
  estorno: boolean;
  descricao: string;
  mes_competencia: string;
};

export type Frequencia = "todos" | "alguns" | "unico";

export type ItemOrcamento = {
  descricao: string;
  categoria: string;
  classe: Classe;
  total: number;
  /** Em quantos meses do período o item aparece. */
  meses: number;
  /** Os meses em que aparece, em ordem. */
  quando: string[];
  /** Valor típico de cada mês em que aparece. */
  porMes: number;
  frequencia: Frequencia;
  /** % das despesas (ou das receitas, se for receita) do período. */
  participacao: number;
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const rotuloSemCategoria = "Sem categoria";
// "LOJA X 3/10" e "LOJA X (3/10)" viram o mesmo item.
const semParcela = (d: string) => d.replace(/\s*\(?\d{1,2}\s*\/\s*\d{1,2}\)?\s*$/, "").trim();

export function resumirOrcamento(entrada: {
  meses: string[];
  lancamentos: LancamentoOrcamento[];
  categorias: { id: string; nome: string }[];
  metas: Partial<Record<Classe, number>>;
}) {
  const { meses } = entrada;
  const n = Math.max(meses.length, 1);
  const dentro = new Set(meses);
  const nomeCat = new Map(entrada.categorias.map((c) => [c.id, c.nome]));
  const ls = entrada.lancamentos.filter((l) => dentro.has(l.mes_competencia));
  const v = (l: LancamentoOrcamento) => (l.estorno ? -l.valor : l.valor);
  const fluxo = ls.filter((l) => l.natureza === "fluxo" && l.classe);
  const despesasL = fluxo.filter((l) => l.classe !== "Receita");
  const receitasL = fluxo.filter((l) => l.classe === "Receita");

  // Mês a mês
  const porMes = meses.map((mes) => {
    const classes = Object.fromEntries(CLASSES_DESPESA.map((c) => [c, 0])) as Record<ClasseDespesa, number>;
    let receitas = 0;
    let investimentos = 0;
    for (const l of ls) {
      if (l.mes_competencia !== mes) continue;
      if (l.natureza === "fluxo" && l.classe === "Receita") receitas += v(l);
      else if (l.natureza === "fluxo" && l.classe) classes[l.classe as ClasseDespesa] += v(l);
      else if (l.natureza === "aporte") investimentos -= l.valor;
      else if (l.natureza === "resgate") investimentos += l.valor;
    }
    const despesas = CLASSES_DESPESA.reduce((s, c) => s + classes[c], 0);
    for (const c of CLASSES_DESPESA) classes[c] = r2(classes[c]);
    return { mes, receitas: r2(receitas), despesas: r2(despesas), classes, saldo: r2(receitas - despesas), investimentos: r2(investimentos), acumulado: 0 };
  });
  let acc = 0;
  for (const m of porMes) {
    acc = r2(acc + m.saldo + m.investimentos);
    m.acumulado = acc;
  }

  const receitas = r2(porMes.reduce((s, m) => s + m.receitas, 0));
  const despesas = r2(porMes.reduce((s, m) => s + m.despesas, 0));
  const investimentos = r2(porMes.reduce((s, m) => s + m.investimentos, 0));
  const saldo = r2(receitas - despesas);

  // Classes contra a meta (percentual da receita do período).
  const porClasse = CLASSES_DESPESA.map((classe) => {
    const valor = r2(porMes.reduce((s, m) => s + m.classes[classe], 0));
    const percentual = receitas > 0 ? r2((valor / receitas) * 100) : null;
    const meta = entrada.metas[classe] ?? null;
    const metaValor = meta !== null && receitas > 0 ? r2((receitas * meta) / 100) : null;
    const status: StatusMeta = statusDaMeta(percentual, meta);
    const excesso = metaValor !== null && valor > metaValor ? r2(valor - metaValor) : 0;
    return { classe, valor, mediaMensal: r2(valor / n), percentual, meta, metaValor, status, excesso, excessoMensal: r2(excesso / n) };
  });

  // Itens: mesma descrição (sem a parcela) e mesma categoria/classe.
  function agruparItens(lista: LancamentoOrcamento[], base: number): ItemOrcamento[] {
    const grupos = new Map<string, { l: LancamentoOrcamento; total: number; meses: Set<string> }>();
    for (const l of lista) {
      const k = `${normalizarDescricao(semParcela(l.descricao))}|${l.categoria_id ?? ""}|${l.classe}`;
      const g = grupos.get(k) ?? { l, total: 0, meses: new Set<string>() };
      g.total += v(l);
      g.meses.add(l.mes_competencia);
      grupos.set(k, g);
    }
    return [...grupos.values()]
      .map((g) => ({
        descricao: semParcela(g.l.descricao) || g.l.descricao,
        categoria: (g.l.categoria_id && nomeCat.get(g.l.categoria_id)) || rotuloSemCategoria,
        classe: g.l.classe!,
        total: r2(g.total),
        meses: g.meses.size,
        quando: [...g.meses].sort(),
        porMes: r2(g.total / g.meses.size),
        frequencia: (g.meses.size >= n ? "todos" : g.meses.size === 1 && n > 1 ? "unico" : "alguns") as Frequencia,
        participacao: base > 0 ? g.total / base : 0,
      }))
      .filter((i) => i.total !== 0)
      .sort((a, b) => b.total - a.total);
  }

  const itensDespesa = agruparItens(despesasL, despesas);
  const ids = [...new Set(despesasL.map((l) => l.categoria_id ?? ""))];
  const porCategoria = ids
    .map((id) => {
      const nome = (id && nomeCat.get(id)) || rotuloSemCategoria;
      const doGrupo = despesasL.filter((l) => (l.categoria_id ?? "") === id);
      const valor = r2(doGrupo.reduce((s, l) => s + v(l), 0));
      // Classe principal da categoria (a de maior valor).
      const porClasseCat = new Map<Classe, number>();
      for (const l of doGrupo) porClasseCat.set(l.classe!, (porClasseCat.get(l.classe!) ?? 0) + v(l));
      const classe = [...porClasseCat.entries()].sort((a, b) => b[1] - a[1])[0][0];
      return {
        id: id || "sem",
        nome,
        classe,
        valor,
        mediaMensal: r2(valor / n),
        pctReceita: receitas > 0 ? valor / receitas : null,
        pctDespesas: despesas > 0 ? valor / despesas : 0,
        itens: itensDespesa.filter((i) => i.categoria === nome),
      };
    })
    .filter((c) => c.valor !== 0)
    .sort((a, b) => b.valor - a.valor);

  const mesesNegativos = porMes.filter((m) => m.saldo < 0).length;
  return {
    meses: n,
    receitas,
    despesas,
    saldo,
    investimentos,
    saldoAposInvestimentos: r2(saldo + investimentos),
    media: { receitas: r2(receitas / n), despesas: r2(despesas / n), saldo: r2(saldo / n) },
    mesesNegativos,
    /** Quanto cortar por mês, em média, para fechar o período sem déficit (0 se já fecha). */
    corteMensal: saldo < 0 ? r2(-saldo / n) : 0,
    porMes,
    porClasse,
    porCategoria,
    maioresItens: itensDespesa.slice(0, 10),
    receitasPorItem: agruparItens(receitasL, receitas),
    /** Itens que aparecem em só parte dos meses (sazonais: IPVA, IPTU, matrícula, viagens). */
    sazonais: itensDespesa.filter((i) => i.frequencia !== "todos").slice(0, 10),
  };
}

export type ResumoOrcamento = ReturnType<typeof resumirOrcamento>;
