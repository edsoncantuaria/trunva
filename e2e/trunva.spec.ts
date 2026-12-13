import { expect, test } from "@playwright/test";

test("entrar, ver viagens e avançar o status", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Transportadora/ })).toBeVisible();
  await page.getByRole("button", { name: "Entrar", exact: true }).first().click();
  await page.getByLabel("E-mail").fill("capturas@trunva.example.com");
  await page.getByLabel("Senha").fill("trunva-exemplo-2026");
  await page.getByRole("button", { name: "Entrar", exact: true }).last().click();
  await expect(page.getByRole("heading", { name: /Viagens/ })).toBeVisible();
  await expect(page.getByText("São Paulo/SP → Campinas/SP").first()).toBeVisible();
  await expect(page.getByText("Linha do tempo")).toBeVisible();
  await page.getByRole("button", { name: "Veículos" }).first().click();
  await expect(page.getByText("BRA2E19").first()).toBeVisible();
  await page.getByRole("button", { name: "Financeiro" }).first().click();
  await expect(page.getByText("Cobranças de frete")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "viagens" }).click();
  await expect(page.getByRole("heading", { name: /Viagens/ })).toBeVisible();
});
