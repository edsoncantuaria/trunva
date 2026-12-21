import { expect, test } from "@playwright/test";

test("entrar, ver viagens, vencimentos, rota e financeiro sob demanda", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Transportadora/ })).toBeVisible();
  // um único CTA primário no hero; os planos repetem a ação em botões secundários
  await expect(page.locator(".vt-primary")).toHaveCount(1);
  await expect(page.locator(".vt-hero").getByRole("button", { name: "Criar conta" })).toHaveCount(
    1,
  );
  await page.getByRole("button", { name: "Entrar", exact: true }).first().click();
  await page.getByLabel("E-mail").fill("capturas@trunva.example.com");
  await page.getByLabel("Senha").fill("trunva-exemplo-2026");
  await page.getByRole("button", { name: "Entrar", exact: true }).last().click();
  await expect(page.getByRole("heading", { name: /Viagens/ })).toBeVisible();
  await expect(page.getByLabel("Despacho de hoje")).toBeVisible();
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
  await page.getByRole("button", { name: "Frota" }).first().click();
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

test("busca global e CTA do cabeçalho abrem as telas certas", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Entrar", exact: true }).first().click();
  await page.getByLabel("E-mail").fill("capturas@trunva.example.com");
  await page.getByLabel("Senha").fill("trunva-exemplo-2026");
  await page.getByRole("button", { name: "Entrar", exact: true }).last().click();
  await expect(page.getByRole("heading", { name: /Viagens/ })).toBeVisible();

  const search = page.getByRole("searchbox", { name: /Buscar viagens/ });
  await search.fill("Campinas");
  const pop = page.getByRole("listbox", { name: /Buscar viagens/ });
  await expect(pop).toBeVisible();
  await pop.getByRole("option").first().click();
  await expect(page.getByRole("heading", { name: /Viagens/ })).toBeVisible();
  await expect(search).toHaveValue("");

  await search.fill("Scania");
  await expect(pop).toBeVisible();
  await pop.getByRole("option").first().click();
  await expect(page.getByRole("heading", { name: /Veículos/ })).toBeVisible();

  await page.getByRole("button", { name: "Nova viagem" }).click();
  await expect(page.getByRole("dialog", { name: "Montar viagem" })).toBeVisible();
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("dialog", { name: "Montar viagem" })).toHaveCount(0);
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

test("landing com foto, etapas editoriais, prova frete e capacidade e cabe em 390px", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Seções da landing" })).toBeVisible();
  await expect(page.getByLabel("Etapas da viagem")).toBeVisible();
  await expect(page.getByRole("img", { name: /Carreta com cavalo vermelho/ })).toBeVisible();
  await expect(page.getByText("Dados de exemplo").first()).toBeVisible();
  await expect(page.getByText("BRA2E19").first()).toBeVisible();
  await expect(page.getByText("3526 0000 •••• •••• 0000 5700 1000 ••••")).toBeVisible();

  // prova interativa usa a regra real: 98 km · 8.200 kg = 45000 + 41160 + 147600 = R$ 2.337,60
  const kmInput = page.getByLabel("Distância (km)");
  const kgInput = page.getByLabel("Peso (kg)");
  await expect(page.getByText("R$ 2.337,60")).toBeVisible();
  await kgInput.fill("30000");
  await expect(page.getByText(/Acima da capacidade/)).toBeVisible();
  await expect(page.getByText("R$ 6.261,60")).toBeVisible();
  await kmInput.fill("10");
  await kgInput.fill("10");
  await expect(page.getByText(/Mínimo da tabela aplicado/)).toBeVisible();
  await expect(page.getByText("R$ 650,00")).toBeVisible();

  await page.getByRole("button", { name: /Entregue/ }).click();
  await expect(page.getByText(/Comprovante com foto/)).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
});
