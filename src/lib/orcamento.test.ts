import { describe, expect, it } from "vitest";
import { resumirOrcamento, type LancamentoOrcamento } from "./orcamento";

const L = (mes: string, classe: LancamentoOrcamento["classe"], valor: number, descricao: string, categoria_id: string | null = null, extra: Partial<LancamentoOrcamento> = {}): LancamentoOrcamento => ({
  natureza: "fluxo",
  classe,
  categoria_id,
  valor,
  estorno: false,
  descricao,
  mes_competencia: mes,
  ...extra,
});
const meses = ["2026-12", "2027-01", "2027-02"];
const categorias = [
  { id: "mor", nome: "Moradia" },
  { id: "esc", nome: "Educação" },
  { id: "lz", nome: "Lazer" },
];
const lancs: LancamentoOrcamento[] = [
  ...meses.flatMap((m) => [
    L(m, "Receita", 10000, "Salário"),
    L(m, "Despesa básica", 6000, "Aluguel", "mor"),
    L(m, "Padrão de vida", 3000, "Restaurantes", "lz"),
  ]),
  L("2026-12", "Receita", 10000, "13º salário"),
  L("2027-01", "Despesa básica", 2500, "Matrícula escola", "esc"),
  L("2027-02", "Despesa básica", 1500, "Material escolar 1/2", "esc"),
  L("2027-02", "Padrão de vida", 9000, "Viagem", "lz"),
  L("2027-02", "Padrão de vida", 500, "Restaurantes", "lz", { estorno: true }),
  L("2027-01", null, 999, "Pagamento fatura", null, { natureza: "transferencia" }),
  L("2027-01", null, 1000, "Aplicação", null, { natureza: "aporte" }),
  L("2027-03", "Despesa básica", 99999, "Fora do período", "mor"),
];

describe("resumirOrcamento", () => {
  const r = resumirOrcamento({ meses, lancamentos: lancs, categorias, metas: { "Despesa básica": 50, "Padrão de vida": 30 } });

  it("totais, médias e déficit do período", () => {
    expect(r.receitas).toBe(40000);
    expect(r.despesas).toBe(18000 + 4000 + 9000 + 9000 - 500);
    expect(r.saldo).toBe(40000 - 39500);
    expect(r.investimentos).toBe(-1000);
    expect(r.media.despesas).toBe(13166.67);
    expect(r.corteMensal).toBe(0);
    expect(r.mesesNegativos).toBe(2);
    expect(r.porMes.map((m) => m.saldo)).toEqual([11000, -1500, -9000]);
    expect(r.porMes.map((m) => m.acumulado)).toEqual([11000, 8500, -500]);
  });

  it("classes contra a meta com o excesso em reais", () => {
    const basica = r.porClasse.find((c) => c.classe === "Despesa básica")!;
    expect(basica).toMatchObject({ valor: 22000, percentual: 55, metaValor: 20000, status: "atencao", excesso: 2000, excessoMensal: 666.67 });
    const padrao = r.porClasse.find((c) => c.classe === "Padrão de vida")!;
    expect(padrao).toMatchObject({ valor: 17500, percentual: 43.75, status: "acima", excesso: 5500 });
    expect(r.porClasse.find((c) => c.classe === "Doações")!.status).toBe("sem-meta");
  });

  it("categorias em ordem, com itens agrupados e frequência", () => {
    expect(r.porCategoria.map((c) => c.nome)).toEqual(["Moradia", "Lazer", "Educação"]);
    const lazer = r.porCategoria[1];
    expect(lazer.valor).toBe(17500);
    expect(lazer.itens.map((i) => [i.descricao, i.total, i.meses, i.frequencia])).toEqual([
      ["Viagem", 9000, 1, "unico"],
      ["Restaurantes", 8500, 3, "todos"],
    ]);
    expect(r.porCategoria[2].itens.map((i) => i.descricao)).toEqual(["Matrícula escola", "Material escolar"]);
    expect(r.maioresItens[0]).toMatchObject({ descricao: "Aluguel", total: 18000, porMes: 6000, categoria: "Moradia" });
    expect(r.sazonais.map((i) => i.descricao)).toEqual(["Viagem", "Matrícula escola", "Material escolar"]);
    expect(r.receitasPorItem.map((i) => [i.descricao, i.frequencia])).toEqual([
      ["Salário", "todos"],
      ["13º salário", "unico"],
    ]);
  });

  it("corte mensal quando o período fecha no vermelho", () => {
    const d = resumirOrcamento({ meses, lancamentos: [...lancs, L("2027-02", "Sonhos", 3000, "Reforma")], categorias, metas: {} });
    expect(d.saldo).toBe(-2500);
    expect(d.corteMensal).toBe(833.33);
    expect(d.porCategoria.at(-1)!.nome).toBe("Sem categoria");
  });
});
