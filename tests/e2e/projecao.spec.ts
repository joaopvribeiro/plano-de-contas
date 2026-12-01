/**
 * Projeção do orçamento previsto (consultor).
 */
import { expect, test } from "@playwright/test";
import { backendDisponivel, entrarComo } from "./apoio/sessao";

test.skip(!backendDisponivel, "Precisa do backend local (E2E_JWT_SECRET ou E2E_SENHA).");

test("membro não vê a projeção", async ({ context, baseURL, page }) => {
  await entrarComo(context, "membro", baseURL!);
  await page.goto("/lancamentos");
  await expect(page.getByRole("link", { name: "Projetar orçamento" })).toHaveCount(0);
});

test("consultor projeta sem duplicar o que já existe", async ({ context, baseURL, page }) => {
  await entrarComo(context, "consultor", baseURL!);
  await page.goto("/lancamentos/projetar?de=2027-06");
  await expect(page.getByRole("link", { name: /junho\/2027/i })).toHaveAttribute("aria-current", "page");
  const primeira = page.getByRole("listitem").filter({ has: page.getByLabel("Repetição") }).first();
  await primeira.getByLabel("Repetição").selectOption("meses");
  await expect(primeira.getByText("jul/27")).toBeVisible();
  await primeira.getByLabel("Repetição").selectOption("todos");
  await page.getByRole("button", { name: "Projetar orçamento" }).click();
  await expect(page.getByText(/0 lançamentos previstos criados; \d+ já existiam e não foram duplicados/)).toBeVisible();
});

test("parcelada na obs segue só pelas parcelas que faltam; refazer corrige", async ({ context, baseURL, page }) => {
  await entrarComo(context, "consultor", baseURL!);
  await page.goto("/lancamentos/importar-previsto", { waitUntil: "networkidle" });
  await page
    .getByLabel("Cole aqui as linhas da planilha, com o cabeçalho")
    .fill(["mês\tdescrição\tvalor\tconta\tcategoria\tclasse\tnatureza\tobs", "2027-05\tSofá loja\t500,00\t\tMoradia\t\t\tparcela 2 de 4"].join("\n"));
  await page.getByRole("button", { name: "Importar 1 linha(s)" }).click();
  await expect(page.getByText("1 linhas importadas")).toBeVisible();

  await page.goto("/lancamentos/projetar?de=2027-05", { waitUntil: "networkidle" });
  const sofa = page.getByRole("listitem").filter({ hasText: "Sofá loja" });
  await expect(sofa.getByText("Parcela 2/4 · faltam 2")).toBeVisible();
  await expect(sofa.getByLabel("Repetição")).toHaveValue("por_n");
  await expect(sofa.getByRole("spinbutton", { name: "Meses" })).toHaveValue("2");
  await page.getByRole("button", { name: "Projetar orçamento" }).click();
  await expect(page.getByText(/lançamentos previstos criados/)).toBeVisible();

  await page.goto("/lancamentos/orcamento?periodo=2027", { waitUntil: "networkidle" });
  await page.locator("summary", { hasText: "Moradia" }).click();
  await expect(page.getByRole("rowheader", { name: /Sofá loja\s*em mai\/27, jun\/27, jul\/27/ })).toBeVisible();

  // Refazer com 1 mês só: a cópia de julho sai.
  await page.goto("/lancamentos/projetar?de=2027-05", { waitUntil: "networkidle" });
  const de_novo = page.getByRole("listitem").filter({ hasText: "Sofá loja" });
  await de_novo.getByRole("spinbutton", { name: "Meses" }).fill("1");
  await page.getByText("Refazer a projeção").click();
  await page.getByRole("button", { name: "Projetar orçamento" }).click();
  await expect(page.getByText(/da projeção anterior substituídos/)).toBeVisible();
  await page.goto("/lancamentos/orcamento?periodo=2027", { waitUntil: "networkidle" });
  await page.locator("summary", { hasText: "Moradia" }).click();
  await expect(page.getByRole("rowheader", { name: /Sofá loja\s*em mai\/27, jun\/27$/ })).toBeVisible();
});
