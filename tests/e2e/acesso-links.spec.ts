/**
 * Links de e-mail que filtros corporativos abrem antes da pessoa, e senha provisória.
 */
import { expect, test } from "@playwright/test";
import { backendDisponivel, entrarComo } from "./apoio/sessao";

test.skip(!backendDisponivel, "Precisa do backend local (E2E_JWT_SECRET ou E2E_SENHA).");

test("abrir o link do e-mail não gasta o acesso: só o clique em Continuar confirma", async ({ page }) => {
  await page.goto("/auth/confirm?token_hash=abc123&type=email&next=%2Fdashboard");
  await expect(page).toHaveURL(/\/auth\/entrar\?/);
  await expect(page.getByRole("heading", { name: "Entrar na Resolutto Family" })).toBeVisible();
  await page.getByRole("button", { name: "Continuar" }).click();
  // Token falso: volta ao login pedindo um link novo.
  await expect(page).toHaveURL(/\/login\?erro=link/);
  await expect(page.getByText("O link de acesso expirou ou já foi usado.")).toBeVisible();
});

test("login com senha abre direto na aba de senha", async ({ page }) => {
  await page.goto("/login?modo=senha");
  await expect(page.getByRole("tab", { name: "E-mail e senha" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByLabel("Senha")).toBeVisible();
});

test("conta com senha provisória precisa criar a senha antes de usar", async ({ context, baseURL, page }) => {
  await entrarComo(context, "membro", baseURL!, { senha_provisoria: true });
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/conta\?trocar=1/);
  await expect(page.getByText("Você entrou com uma senha provisória.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Criar minha senha" })).toBeVisible();
});
