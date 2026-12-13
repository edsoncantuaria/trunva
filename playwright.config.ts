import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  timeout: 60000,
  use: { baseURL: "http://127.0.0.1:4324" },
  webServer: {
    command: "npm run build && node dist/main.js",
    url: "http://127.0.0.1:4324/api/health",
    reuseExistingServer: false,
    timeout: 240000,
    env: { PORT: "4324", DATABASE_PATH: "/tmp/trunva-e2e.db", SEED_DEMO: "1", SEED_RESET: "1" },
  },
});
