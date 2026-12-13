import { expect, test } from "@playwright/test";

test("eu entro, vejo minhas viagens e avanço o status", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /administro a minha transportadora/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Eu entro", exact: true }).first().click();
  await page.getByLabel("Meu e-mail").fill("capturas@trunva.example.com");
  await page.getByLabel("Minha senha").fill("trunva-exemplo-2026");
  await page.getByRole("button", { name: "Eu entro", exact: true }).last().click();
  await expect(page.getByRole("heading", { name: /Minhas viagens/ })).toBeVisible();
  await expect(page.getByText("São Paulo/SP → Campinas/SP").first()).toBeVisible();
  await expect(page.getByText("Minha linha do tempo")).toBeVisible();
  await page.getByRole("button", { name: "Meus veículos" }).first().click();
  await expect(page.getByText("BRA2E19").first()).toBeVisible();
  await page.getByRole("button", { name: "Meu financeiro" }).first().click();
  await expect(page.getByText("Minhas cobranças de frete")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "viagens" }).click();
  await expect(page.getByRole("heading", { name: /Minhas viagens/ })).toBeVisible();
});
