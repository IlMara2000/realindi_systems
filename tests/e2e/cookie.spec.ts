// Smoke test del documento cookie, nel browser vero: le tre cose che sono già
// tornate indietro una volta — il banner che si apre da solo su /cookie, la
// tabella senza righe, «Rivedi l'avviso» che spegne il fuoco — qui si vedono
// sul server reale e non in happy-dom.
import { test, expect } from "@playwright/test";

test.describe("documento cookie", () => {
  test("alla prima visita l'avviso resta chiuso", async ({ page }) => {
    await page.goto("/cookie");
    await expect(page.locator("#cookie-banner")).toBeHidden();
    await expect(page.locator("body")).not.toHaveClass(/cookie-avviso-aperto/);
  });

  test("la tabella ha due righe e quattro intestazioni di colonna", async ({ page }) => {
    await page.goto("/cookie");
    const tabella = page.locator("table.tabella-cookie");
    await expect(tabella).toBeVisible();
    await expect(tabella.locator("tbody tr")).toHaveCount(2);
    await expect(tabella.locator('th[scope="col"]')).toHaveCount(4);
    await expect(tabella.locator(".tabella-cookie__nome")).toHaveText([
      "crm_session",
      "cookie_avviso",
    ]);
  });

  test("«Rivedi l'avviso» si spegne e porta il fuoco su «OK»", async ({ page }) => {
    await page.goto("/cookie");
    const rivedi = page.getByRole("button", { name: "Rivedi l'avviso" });
    await expect(rivedi).toBeEnabled();

    await rivedi.click();

    await expect(page.locator("#cookie-banner")).toBeVisible();
    await expect(rivedi).toBeDisabled();
    // Il bottone spento non deve lasciare il fuoco sul body.
    await expect(page.locator("#cookie-ok")).toBeFocused();
  });
});

test("sulla vetrina l'avviso si apre da solo", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#cookie-banner")).toBeVisible();
  await expect(page.getByRole("button", { name: "OK" })).toBeVisible();
});
