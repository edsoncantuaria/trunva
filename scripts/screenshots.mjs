import { spawn } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { chromium } from "@playwright/test";

const port = 4325;
const dbPath = "/tmp/trunva-screenshots.db";
rmSync(dbPath, { force: true });
mkdirSync("capturas", { recursive: true });
const server = spawn("node", ["dist/main.js"], {
  env: { ...process.env, PORT: String(port), DATABASE_PATH: dbPath, SEED_DEMO: "1" },
  stdio: "inherit",
});
const wait = async () => {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (res.ok) return;
    } catch {
      /* sobe ainda */
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("servidor não subiu");
};
try {
  await wait();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForTimeout(500);
  await page.screenshot({ path: "capturas/landing-1440.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: "capturas/landing-390.png" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Entrar", exact: true }).first().click();
  await page.getByLabel("E-mail").fill("capturas@trunva.example.com");
  await page.getByLabel("Senha").fill("trunva-exemplo-2026");
  await page.getByRole("button", { name: "Entrar", exact: true }).last().click();
  await page.getByRole("heading", { name: /Viagens/ }).waitFor();
  await page.waitForTimeout(400);
  await page.screenshot({ path: "capturas/viagens-1440.png" });
  for (const [nav, file] of [
    ["Veículos", "veiculos"],
    ["Motoristas", "motoristas"],
    ["Documentos fiscais", "fiscal"],
    ["Financeiro", "financeiro"],
    ["Relatório", "relatorio"],
  ]) {
    await page.getByRole("button", { name: nav }).first().click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `capturas/${file}-1440.png` });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "viagens" }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: "capturas/viagens-390.png" });
  await page.getByRole("button", { name: "veículos" }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: "capturas/veiculos-390.png" });
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: "capturas/veiculos-768.png" });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.getByRole("button", { name: "Viagens" }).first().click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: "capturas/viagens-1366.png" });
  await browser.close();
  console.log("capturas gravadas em capturas/");
} finally {
  server.kill("SIGTERM");
}
