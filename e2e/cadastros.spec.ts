import { expect, test } from "@playwright/test";

async function loginDemo(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Entrar", exact: true }).first().click();
  await page.getByLabel("E-mail").fill("capturas@trunva.example.com");
  await page.getByLabel("Senha").fill("trunva-exemplo-2026");
  await page.getByRole("button", { name: "Entrar", exact: true }).last().click();
  await expect(page.getByRole("heading", { name: /Viagens/ })).toBeVisible();
}

test("conta vazia: CTA cria cadastro por cima, preserva o formulário e já seleciona; Esc fecha só o topo", async ({
  page,
}) => {
  const email = `vazia-${Date.now()}-${Math.floor(Math.random() * 1000)}@teste.example.com`;
  await page.goto("/");
  await page.locator(".vt-primary").click();
  await page.getByLabel("Transportadora").fill("Transportes Vazia");
  await page.getByLabel("Nome").fill("Marina");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill("senha-de-teste-2026");
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByRole("heading", { name: /Viagens/ })).toBeVisible();

  await page.locator(".page-head").getByRole("button", { name: "Montar viagem" }).click();
  const trip = page.getByRole("dialog", { name: "Montar viagem" });
  await expect(trip).toBeVisible();
  await expect(trip.getByRole("button", { name: "+ Cadastrar veículo" })).toBeVisible();

  // CTA abre o cadastro por cima; Esc fecha só o de cima
  await trip.getByRole("button", { name: "+ Cadastrar veículo" }).click();
  let nested = page.getByRole("dialog", { name: "Cadastrar veículo" });
  await expect(nested).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(nested).toHaveCount(0);
  await expect(trip).toBeVisible();

  // cria o veículo e já seleciona no formulário de origem
  await trip.getByRole("button", { name: "+ Cadastrar veículo" }).click();
  nested = page.getByRole("dialog", { name: "Cadastrar veículo" });
  await nested.getByLabel("Placa").fill("ABC1D23");
  await nested.getByRole("button", { name: "Salvar" }).click();
  await expect(nested).toHaveCount(0);
  await expect(trip).toBeVisible();
  await expect(trip.getByRole("button", { name: "Veículo" })).toContainText("ABC1D23");

  // picker dentro do modal: Esc fecha só a lista
  await trip.getByRole("button", { name: "Veículo" }).click();
  await expect(page.getByRole("listbox", { name: "Veículo" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox", { name: "Veículo" })).toHaveCount(0);
  await expect(trip).toBeVisible();

  // motorista com CTA
  await expect(trip.getByRole("button", { name: "+ Cadastrar motorista" })).toBeVisible();
  await trip.getByRole("button", { name: "+ Cadastrar motorista" }).click();
  nested = page.getByRole("dialog", { name: "Cadastrar motorista" });
  await nested.getByLabel("Nome").fill("Carlos Menezes");
  await nested.getByRole("button", { name: "Salvar" }).click();
  await expect(nested).toHaveCount(0);
  await expect(trip.getByRole("button", { name: "Motorista" })).toContainText("Carlos Menezes");

  await trip.getByLabel("Origem").fill("Origem teste");
  await trip.getByLabel("Destino").fill("Destino teste");
  await trip.getByRole("button", { name: "Continuar" }).click();
  await expect(trip.getByRole("tab", { name: /Carga e frete/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );

  // carga sem cliente: CTA de carga → CTA de cliente aninhado → volta e seleciona
  await expect(trip.getByRole("button", { name: "+ Cadastrar carga" })).toBeVisible();
  await trip.getByRole("button", { name: "+ Cadastrar carga" }).click();
  const loadDialog = page.getByRole("dialog", { name: "Cadastrar carga" });
  await expect(loadDialog).toBeVisible();
  await expect(loadDialog.getByRole("button", { name: "+ Cadastrar cliente" })).toBeVisible();
  await loadDialog.getByRole("button", { name: "+ Cadastrar cliente" }).click();
  const clientDialog = page.getByRole("dialog", { name: "Cadastrar cliente" });
  await clientDialog.getByLabel("Cliente").fill("Cliente Teste");
  await clientDialog.getByRole("button", { name: "Salvar" }).click();
  await expect(clientDialog).toHaveCount(0);
  await expect(loadDialog.getByRole("button", { name: "Cliente" })).toContainText("Cliente Teste");
  await loadDialog.getByLabel("Descrição").fill("Carga teste");
  await loadDialog.getByRole("button", { name: "Salvar" }).click();
  await expect(loadDialog).toHaveCount(0);
  await expect(trip.getByRole("button", { name: "Cargas desta viagem" })).toContainText(
    "Carga teste",
  );

  await trip.getByRole("button", { name: "Salvar" }).click();
  await expect(trip).toHaveCount(0);
  await expect(page.getByText("Origem teste → Destino teste").first()).toBeVisible();

  // cadastro pelo botão claro no topo, sem formulário no rodapé da página
  await page.locator(".dispatch-nav").getByRole("button", { name: "Frota" }).click();
  await expect(page.getByRole("heading", { name: "Veículos" })).toBeVisible();
  await expect(page.locator(".content .form-grid")).toHaveCount(0);
  const openVehicle = page.locator(".page-head").getByRole("button", { name: "Cadastrar veículo" });
  await openVehicle.click();
  const vehicleDialog = page.getByRole("dialog", { name: "Cadastrar veículo" });
  await expect(vehicleDialog).toBeVisible();
  await expect(page.locator(".content .form-grid")).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document
            .querySelector('[role="dialog"][aria-label="Cadastrar veículo"]')
            ?.contains(document.activeElement) ?? false,
      ),
    )
    .toBe(true);
  await page.keyboard.press("Escape");
  await expect(vehicleDialog).toHaveCount(0);
  await expect(openVehicle).toBeFocused();
});

test("abas com setas/Home/End separam seções empilhadas", async ({ page }) => {
  await loginDemo(page);
  await page.getByRole("button", { name: "Financeiro" }).first().click();
  const tabs = page.getByRole("tablist", { name: "Financeiro" });
  await expect(tabs).toBeVisible();
  await page.getByRole("tab", { name: "Cobranças de frete" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Custos de viagem" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.keyboard.press("Home");
  await expect(page.getByRole("tab", { name: "Cobranças de frete" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.keyboard.press("End");
  await expect(page.getByRole("tab", { name: "Custos de viagem" })).toHaveAttribute(
    "aria-selected",
    "true",
  );

  await page.getByRole("button", { name: "Relatório" }).first().click();
  await expect(page.getByRole("heading", { name: "Por veículo" })).toBeVisible();
  await page.getByRole("tab", { name: "Por motorista" }).click();
  await expect(page.getByRole("heading", { name: "Por motorista" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Por veículo" })).toHaveCount(0);

  await page.getByRole("button", { name: "Plano e conta" }).first().click();
  await page.getByRole("tab", { name: "Plano e cobrança" }).click();
  await expect(page.getByText("Histórico de cobranças")).toBeVisible();
  await page.getByRole("tab", { name: "Equipe" }).click();
  await expect(page.locator(".table-wrap")).toBeVisible();
});

test("celular 390: menus de seleção abrem dentro da tela e acima da barra inferior", async ({
  page,
}) => {
  await loginDemo(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".bottom-bar").getByRole("button", { name: "mais" }).click();
  await page
    .getByRole("menu", { name: "Mais" })
    .getByRole("button", { name: "Financeiro" })
    .click();
  await expect(page.getByRole("heading", { name: /Financeiro/ })).toBeVisible();

  const bar = await page.locator(".bottom-bar").boundingBox();
  expect(bar).not.toBeNull();
  await page.getByRole("button", { name: "Cliente" }).click();
  const filterList = page.getByRole("listbox", { name: "Cliente" });
  await expect(filterList).toBeVisible();
  const listBox = await filterList.boundingBox();
  expect(listBox).not.toBeNull();
  expect(listBox!.x).toBeGreaterThanOrEqual(0);
  expect(listBox!.x + listBox!.width).toBeLessThanOrEqual(390);
  expect(listBox!.y).toBeGreaterThanOrEqual(0);
  expect(listBox!.y + listBox!.height).toBeLessThanOrEqual(bar!.y + 1);
  await filterList.getByRole("option").nth(1).click();
  await expect(filterList).toHaveCount(0);

  await page.locator(".bottom-bar").getByRole("button", { name: "viagens" }).click();
  await page.locator(".page-head").getByRole("button", { name: "Montar viagem" }).click();
  const dialog = page.getByRole("dialog", { name: "Montar viagem" });
  await dialog.getByRole("button", { name: "Veículo" }).click();
  const pickList = page.getByRole("listbox", { name: "Veículo" });
  await expect(pickList).toBeVisible();
  const pickBox = await pickList.boundingBox();
  expect(pickBox).not.toBeNull();
  expect(pickBox!.x).toBeGreaterThanOrEqual(0);
  expect(pickBox!.x + pickBox!.width).toBeLessThanOrEqual(390);
  expect(pickBox!.y).toBeGreaterThanOrEqual(0);
  expect(pickBox!.y + pickBox!.height).toBeLessThanOrEqual(bar!.y + 1);
  await pickList.getByRole("option").first().click();
  await expect(dialog.getByRole("button", { name: "Veículo" })).not.toHaveText("");
});

test("falha de rede mantém a sessão com Tentar de novo; 401 leva ao login", async ({ page }) => {
  await loginDemo(page);
  await page.route("**/api/me", (route) =>
    route.fulfill({ status: 503, contentType: "application/json", body: '{"error":"off"}' }),
  );
  await page.reload();
  await expect(page.getByRole("button", { name: "Tentar de novo" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Viagens/ })).toHaveCount(0);
  await page.unroute("**/api/me");
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(page.getByRole("heading", { name: /Viagens/ })).toBeVisible();

  await page.route("**/api/me", (route) =>
    route.fulfill({ status: 401, contentType: "application/json", body: '{"error":"expirada"}' }),
  );
  await page.reload();
  await expect(page.getByRole("heading", { name: "Entrar" })).toBeVisible();
  await expect(page.getByLabel("E-mail")).toBeVisible();
});
