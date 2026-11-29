import { defineConfig, devices } from "@playwright/test";

// Porta dedicata: la suite vitest usa porte effimere, qui invece serve un URL
// noto sia a Playwright sia al webServer che avvia la pagina.
const port = Number(process.env.E2E_PORT ?? 8098);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests/e2e",
  // In CI il primo passaggio può pagare solo un caricamento lento.
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // Lo stesso handler delle funzioni Vercel, con il database della suite:
    // DATABASE_URL arriva dall'ambiente (in CI è il servizio Postgres, in
    // locale va indicato a mano, come per vitest).
    command: "npm run dev",
    env: { CRM_PORT: String(port) },
    url: `${baseURL}/cookie`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
