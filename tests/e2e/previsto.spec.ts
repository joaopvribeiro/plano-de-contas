/**
 * Edição do previsto do mês em tabela, levando as mudanças para os meses seguintes.
 */
import { expect, test } from "@playwright/test";
import { backendDisponivel, entrarComo } from "./apoio/sessao";

test.skip(!backendDisponivel, "Precisa do backend local (E2E_JWT_SECRET ou E2E_SENHA).");

test("membro não edita o previsto", async ({ context, baseURL, page }) => {
  await entrarComo(context, "membro", baseURL!);
  await page.goto("/lancamentos/previsto");
  await expect(page.getByText("O orçamento previsto é montado pelo seu consultor.")).toBeVisible();
});

test("consultor edita, exclui e cria linhas, com e sem os meses seguintes", async ({ context, baseURL, page }) => {
  await entrarComo(context, "consultor", baseURL!);
  await page.goto("/lancamentos/previsto?mes=2027-05", { waitUntil: "networkidle" });

  const basica = page.getByRole("region", { name: "Despesa básica" });
  const aluguel = basica.getByRole("row").filter({ has: page.locator('input[value="Aluguel"]') });
  await aluguel.getByLabel("Valor").fill("5.000,00");
  await expect(page.getByText(/Levar a mudança para os meses seguintes \(\d+ lançamentos?\)/)).toBeChecked();

  const padrao = page.getByRole("region", { name: "Padrão de vida" });
  await padrao.getByRole("button", { name: "Excluir Academia" }).click();
  await page.getByText(/Excluir também dos meses seguintes/).uncheck();

  await padrao.getByRole("button", { name: "Adicionar em Padrão de vida" }).click();
  const nova = padrao.getByRole("row").filter({ hasText: "nova" });
  await nova.getByLabel("Descrição").fill("Personal trainer");
  await nova.getByLabel("Categoria").selectOption({ label: "Saúde" });
  await nova.getByLabel("Classe").selectOption("Padrão de vida");
  await nova.getByLabel("Valor").fill("600");
  await page.getByText(/Repetir nos \d+ meses seguintes do plano/).uncheck();

  await expect(page.getByText("3 alterações em maio de 2027")).toBeVisible();
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(page.getByText(/Salvo em maio de 2027: 1 alterada\(s\), 1 nova\(s\), 1 excluída\(s\); \d+ lançamento\(s\) dos meses seguintes atualizados/)).toBeVisible();

  // Junho: aluguel novo, academia continua, personal não foi repetido.
  await page.getByLabel("Mês", { exact: true }).selectOption("2027-06");
  await expect(page).toHaveURL(/mes=2027-06/);
  await expect(page.getByRole("region", { name: "Despesa básica" }).getByRole("row").filter({ has: page.locator('input[value="Aluguel"]') }).getByLabel("Valor")).toHaveValue("5.000,00");
  await expect(page.locator('input[value="Academia"]')).toHaveCount(1);
  await expect(page.locator('input[value="Personal trainer"]')).toHaveCount(0);
});
