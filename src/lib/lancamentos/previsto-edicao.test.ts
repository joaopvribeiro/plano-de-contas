import { describe, expect, it } from "vitest";
import { copiasSeguintes, totaisPrevisto, type LinhaPrevista } from "./previsto-edicao";

const L = (id: string, mes: string, descricao: string, extra: Partial<LinhaPrevista> = {}): LinhaPrevista => ({
  id,
  mes_competencia: mes,
  descricao,
  conta_id: "c",
  grupo_parcela: null,
  realizado_id: null,
  ...extra,
});

describe("copiasSeguintes", () => {
  const futuros = [
    L("a", "2026-12", "Aluguel"),
    L("b", "2027-01", "ALUGUEL"),
    L("c", "2027-02", "aluguel", { realizado_id: "r" }),
    L("d", "2027-03", "Aluguel", { conta_id: "outra" }),
    L("e", "2027-04", "Aluguel"),
    L("f", "2028-01", "Aluguel"),
    L("g", "2027-01", "Sofá 3/10", { grupo_parcela: "g1" }),
    L("h", "2027-02", "Sofá 4/10", { grupo_parcela: "g1" }),
    L("i", "2027-02", "Sofá 1/5", { grupo_parcela: "g2" }),
  ];

  it("mesma descrição e conta, nos meses seguintes, sem as realizadas e dentro do horizonte", () => {
    expect(copiasSeguintes(futuros[0], "2026-12", "2027-11", futuros)).toEqual(["b", "e"]);
  });

  it("parcelada com grupo: só as parcelas do mesmo grupo", () => {
    expect(copiasSeguintes(L("x", "2026-12", "Sofá 2/10", { grupo_parcela: "g1" }), "2026-12", "2027-11", futuros)).toEqual(["g", "h"]);
  });
});

describe("totaisPrevisto", () => {
  it("separa receitas, despesas e aplicações", () => {
    expect(
      totaisPrevisto([
        { natureza: "fluxo", classe: "Receita", valor: 10000 },
        { natureza: "fluxo", classe: "Despesa básica", valor: 6000.1 },
        { natureza: "fluxo", classe: "Sonhos", valor: 1000 },
        { natureza: "aporte", classe: null, valor: 500 },
        { natureza: "transferencia", classe: null, valor: 999 },
      ]),
    ).toEqual({ receitas: 10000, despesas: 7000.1, saldo: 2999.9, investimentos: -500 });
  });
});
