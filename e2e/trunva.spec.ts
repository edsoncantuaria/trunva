import { expect, test } from "@playwright/test";

test("entrar, ver viagens, vencimentos, rota e financeiro sob demanda", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Transportadora/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Criar conta", exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "Entrar", exact: true }).first().click();
  await page.getByLabel("E-mail").fill("capturas@trunva.example.com");
  await page.getByLabel("Senha").fill("trunva-exemplo-2026");
  await page.getByRole("button", { name: "Entrar", exact: true }).last().click();
  await expect(page.getByRole("heading", { name: /Viagens/ })).toBeVisible();
  await expect(page.getByText("São Paulo/SP → Campinas/SP").first()).toBeVisible();
  await expect(page.getByLabel("Progresso da rota")).toBeVisible();
  await expect(page.getByText("Linha do tempo")).toBeVisible();
  await page.getByRole("tab", { name: "Financeiro" }).click();
  await expect(page.getByText("Margem")).toBeVisible();
  await page.getByRole("tab", { name: "Operação" }).click();
  await expect(page.locator(".alert-banner")).toHaveCount(0);
  await page.getByRole("button", { name: /Ver vencimentos/ }).click();
  await expect(page.getByRole("dialog", { name: "Vencimentos próximos" })).toBeVisible();
  await page.getByRole("button", { name: "Fechar" }).click();
  await page.getByRole("button", { name: "Relatório" }).first().click();
  await expect(page.locator(".summary-strip")).toHaveCount(0);
  await expect(page.locator(".report-summary")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Por veículo" })).toBeVisible();
  await page.getByRole("button", { name: "Veículos" }).first().click();
  await expect(page.getByText("BRA2E19").first()).toBeVisible();
  await page.getByRole("button", { name: "Financeiro" }).first().click();
  await expect(page.getByRole("tab", { name: /Cobranças de frete/ })).toBeVisible();
  await page.getByRole("button", { name: "Mais ações" }).first().click();
  await page.getByRole("menuitem", { name: "Tabela de frete" }).click();
  await expect(page.getByRole("dialog", { name: "Tabela de frete" })).toBeVisible();
  await page.getByRole("button", { name: "Fechar" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "viagens" }).click();
  await expect(page.getByRole("heading", { name: /Viagens/ })).toBeVisible();
});

test("montar viagem em duas etapas com validação e envio", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Entrar", exact: true }).first().click();
  await page.getByLabel("E-mail").fill("capturas@trunva.example.com");
  await page.getByLabel("Senha").fill("trunva-exemplo-2026");
  await page.getByRole("button", { name: "Entrar", exact: true }).last().click();
  await expect(page.getByRole("heading", { name: /Viagens/ })).toBeVisible();

  await page.getByRole("button", { name: "Montar viagem" }).click();
  const dialog = page.getByRole("dialog", { name: "Montar viagem" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("tab", { name: /Viagem/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(dialog.getByLabel("Origem")).toBeVisible();
  await expect(dialog.getByLabel("Distância (km)")).toHaveCount(0);

  await dialog.getByRole("button", { name: "Continuar" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Preencha os campos obrigatórios.");

  await dialog.getByLabel("Origem").fill("Curitiba/PR");
  await dialog.getByLabel("Destino").fill("Joinville/SC");
  await dialog.getByRole("button", { name: "Continuar" }).click();

  await expect(dialog.getByRole("tab", { name: /Carga e frete/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(dialog.getByLabel("Distância (km)")).toBeVisible();
  await expect(dialog.getByLabel("Frete")).toBeVisible();

  await dialog.getByRole("button", { name: "Voltar" }).click();
  await expect(dialog.getByLabel("Origem")).toHaveValue("Curitiba/PR");
  await dialog.getByRole("button", { name: "Continuar" }).click();

  await dialog.getByLabel("Distância (km)").fill("135");
  await dialog.getByLabel("Frete").fill("1850,00");
  await dialog.getByRole("button", { name: "Salvar" }).click();

  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Curitiba/PR → Joinville/SC").first()).toBeVisible();
});

test("landing exibe rota de exemplo, faixa CT-e, margem e sem overflow em 390px", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Marcos da rota" })).toBeVisible();
  await expect(page.getByText("Dados de exemplo")).toBeVisible();
  await expect(page.getByText("BRA2E19")).toBeVisible();
  await expect(page.getByText("3526 0000 •••• •••• 0000 5700 1000 ••••")).toBeVisible();
  await page.getByRole("button", { name: /Entregue/ }).click();
  await expect(page.getByText(/Comprovante com foto/)).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
});
