import { expect, test } from "@playwright/test";
import { backendDisponivel, entrarComo } from "./apoio/sessao";

test.skip(!backendDisponivel, "Precisa do backend local (E2E_JWT_SECRET ou E2E_SENHA).");
test.beforeEach(async ({ context, baseURL }) => entrarComo(context, "membro", baseURL!));

test("resumo do orçamento previsto: período, classes, categorias e itens", async ({ page }) => {
  await page.goto("/lancamentos/orcamento?periodo=horizonte", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Resumo do orçamento" })).toBeVisible();
  const resumo = page.getByRole("region", { name: "Resumo do período" });
  await expect(resumo).toContainText("Receitas previstas");
  await expect(resumo).toContainText(/(Sobra|Déficit) do período/);
  await expect(page.getByText("Por classe contra a meta")).toBeVisible();

  await page.locator("summary", { hasText: "Moradia" }).click();
  await expect(page.getByRole("rowheader", { name: /Aluguel/ }).first()).toBeVisible();

  await page.getByText("Ver a tabela mês a mês").click();
  await page.getByRole("link", { name: "out/26", exact: true }).click();
  await expect(page).toHaveURL(/periodo=2026-10/);
  await expect(page.getByRole("navigation", { name: "Mês" })).toContainText("Outubro de 2026");
});
