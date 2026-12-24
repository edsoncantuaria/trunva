import { expect, test, type Page } from "@playwright/test";

async function loginDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Entrar", exact: true }).first().click();
  await page.getByLabel("E-mail").fill("capturas@trunva.example.com");
  await page.getByLabel("Senha").fill("trunva-exemplo-2026");
  await page.getByRole("button", { name: "Entrar", exact: true }).last().click();
  await expect(page.getByRole("heading", { name: /Viagens/ })).toBeVisible();
}

async function nestedScrollIssues(page: Page, rootSelector: string) {
  return page.evaluate((selector) => {
    const root = document.querySelector(selector);
    if (!root) return ["raiz ausente"];
    const scrollable = (el: Element) => {
      const style = getComputedStyle(el);
      const oy = style.overflowY;
      return (
        (oy === "auto" || oy === "scroll") &&
        el.clientHeight > 0 &&
        el.scrollHeight > el.clientHeight + 2
      );
    };
    const issues: string[] = [];
    const all = Array.from(root.querySelectorAll("*"));
    for (const el of all) {
      if (!scrollable(el)) continue;
      let parent = el.parentElement;
      while (parent && parent !== document.body && parent !== document.documentElement) {
        if (scrollable(parent)) {
          issues.push(
            `${el.tagName}.${String(el.className)} dentro de ${parent.tagName}.${String(parent.className)}`,
          );
          break;
        }
        parent = parent.parentElement;
      }
    }
    return issues;
  }, rootSelector);
}

async function backgroundLocked(page: Page) {
  return page.evaluate(
    () =>
      getComputedStyle(document.documentElement).overflow === "hidden" &&
      getComputedStyle(document.body).overflow === "hidden",
  );
}

test("conteúdo principal não aninha scroll vertical em 1440 e 390", async ({ page }) => {
  await loginDemo(page);
  await page.setViewportSize({ width: 1440, height: 720 });
  expect(await nestedScrollIssues(page, ".content")).toEqual([]);
  await page.getByRole("button", { name: "Financeiro" }).first().click();
  await expect(page.getByRole("heading", { name: /Financeiro/ })).toBeVisible();
  expect(await nestedScrollIssues(page, ".content")).toEqual([]);
  await page.getByRole("button", { name: "Relatório" }).first().click();
  await expect(page.locator(".report-summary")).toBeVisible();
  expect(await nestedScrollIssues(page, ".content")).toEqual([]);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".bottom-bar").getByRole("button", { name: "viagens" }).click();
  await expect(page.getByRole("heading", { name: /Viagens/ })).toBeVisible();
  expect(await nestedScrollIssues(page, ".content")).toEqual([]);
  await page.locator(".bottom-bar").getByRole("button", { name: "mais" }).click();
  await page
    .getByRole("menu", { name: "Mais" })
    .getByRole("button", { name: "Financeiro" })
    .click();
  await expect(page.getByRole("heading", { name: /Financeiro/ })).toBeVisible();
  expect(await nestedScrollIssues(page, ".content")).toEqual([]);
});

test("modal longo tem scroll único no corpo e trava o fundo, em 1440 e 390", async ({ page }) => {
  await loginDemo(page);
  for (const size of [
    { width: 1440, height: 720 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    if (size.width === 390) {
      await page.locator(".bottom-bar").getByRole("button", { name: "veículos" }).click();
    } else {
      await page.locator(".dispatch-nav").getByRole("button", { name: "Frota" }).click();
    }
    await expect(page.getByRole("heading", { name: "Veículos" })).toBeVisible();
    await page.locator(".page-head").getByRole("button", { name: "Cadastrar veículo" }).click();
    const dialog = page.getByRole("dialog", { name: "Cadastrar veículo" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: /Mais detalhes/ }).click();
    expect(await backgroundLocked(page)).toBe(true);
    expect(
      await nestedScrollIssues(page, '[role="dialog"][aria-label="Cadastrar veículo"]'),
    ).toEqual([]);
    const bodyScroll = await dialog.locator(".modal-body").evaluate((el) => {
      const style = getComputedStyle(el);
      return { overflowY: style.overflowY, scrollable: el.scrollHeight > el.clientHeight + 2 };
    });
    expect(bodyScroll.overflowY).toBe("auto");
    if (bodyScroll.scrollable) {
      const before = await page.evaluate(() => window.scrollY);
      await dialog.locator(".modal-body").evaluate((el) => {
        el.scrollTop = 120;
      });
      expect(await page.evaluate(() => window.scrollY)).toBe(before);
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    expect(await backgroundLocked(page)).toBe(false);
  }
});

test("drawer tem scroll próprio no corpo e trava o fundo, em 1440 e 390", async ({ page }) => {
  await loginDemo(page);
  for (const size of [
    { width: 1440, height: 720 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    if (size.width === 390) {
      await page.locator(".bottom-bar").getByRole("button", { name: "viagens" }).click();
    }
    const alertBtn = page.getByRole("button", { name: /Ver vencimentos/ }).first();
    await alertBtn.click();
    const drawer = page.getByRole("dialog", { name: "Vencimentos próximos" });
    await expect(drawer).toBeVisible();
    expect(await backgroundLocked(page)).toBe(true);
    expect(await nestedScrollIssues(page, ".drawer")).toEqual([]);
    const drawerBody = await drawer.locator(".drawer-body").evaluate((el) => {
      const style = getComputedStyle(el);
      return { overflowY: style.overflowY };
    });
    expect(drawerBody.overflowY).toBe("auto");
    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
    expect(await backgroundLocked(page)).toBe(false);
  }
});
