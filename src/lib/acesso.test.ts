import { describe, expect, it } from "vitest";
import { destinoDeFalha, destinoInterno, gerarSenhaProvisoria } from "./acesso";

describe("acesso", () => {
  it("link usado: convite volta ao convite; o resto vai ao login", () => {
    const c = "/convite/0d0d0d0d-0000-4000-8000-000000000001";
    expect(destinoDeFalha(c)).toBe(`${c}?link=usado`);
    expect(destinoDeFalha("/dashboard")).toBe("/login?erro=link&next=%2Fdashboard");
  });

  it("só aceita destinos internos", () => {
    expect(destinoInterno("//mal.com")).toBe("/");
    expect(destinoInterno("https://mal.com")).toBe("/");
    expect(destinoInterno("/conta")).toBe("/conta");
  });

  it("senha provisória em 3 blocos, sem caracteres ambíguos, e diferente a cada vez", () => {
    const s = gerarSenhaProvisoria();
    expect(s).toMatch(/^[A-HJ-NP-Za-hj-np-z2-9]{4}-[A-HJ-NP-Za-hj-np-z2-9]{4}-[A-HJ-NP-Za-hj-np-z2-9]{4}$/);
    expect(gerarSenhaProvisoria()).not.toBe(s);
  });
});
