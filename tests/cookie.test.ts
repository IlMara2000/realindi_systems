// Accordo sui cookie (pagina pubblica). Il documento è statico e non richiede
// sessione; l'avviso lo imposta /cookie.js nel browser, non il server, quindi
// qui si controllano pagina, script, CSS e i percorsi che devono rispondere 404.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { readFileSync } from "node:fs";
import { Window } from "happy-dom";
import { startServer, type RunningServer } from "../scripts/dev-server.js";
// Side-effect: carica DATABASE_URL_TEST da .env come helpers.ts.
import "../tests/helpers.js";
import { httpFetch } from "../tests/helpers.js";

let server: RunningServer;
let base: string;

beforeAll(async () => {
  server = await startServer(0);
  base = `http://127.0.0.1:${server.port}`;
});

afterAll(async () => {
  await server.close();
});

function css(file: string): string {
  return readFileSync(new URL(`../public/${file}`, import.meta.url), "utf8");
}

describe("rotta /cookie", () => {
  it("serve la pagina cookie come HTML", async () => {
    const res = await httpFetch(base + "/cookie");
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(text).toContain('<body class="page-cookie">');
    expect(text).toContain('<script src="/cookie.js"></script>');
    // Dopo «OK» il banner si chiude: le azioni devono restare nella pagina.
    expect(text).toContain("data-cookie-rivedi");
    expect(text).toContain("data-cookie-cancella");
    expect(text).toContain("Cookie — REALINDI SYSTEMS");
  });

  it("non richiede sessione", async () => {
    const res = await httpFetch(base + "/cookie");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).not.toContain("application/json");
  });

  it("serve lo script del banner", async () => {
    const res = await httpFetch(base + "/cookie.js");
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("javascript");
    expect(text).toContain("cookie_avviso");
    // 30 giorni, scritto una volta sola come costante dello script.
    expect(text).toContain("MAX_AGE = 2592000");
    expect(text).toContain("Max-Age=");
    expect(text).toContain("SameSite=Lax");
    expect(text).toContain("cookie-banner");
  });

  it("la rotta non è un prefisso: /cookienon non serve la pagina", async () => {
    const res = await httpFetch(base + "/cookienon");
    expect(res.status).not.toBe(200);
    expect(await res.text()).not.toContain('<body class="page-cookie">');
  });
});

describe("link alla pagina cookie", () => {
  it("il footer della vetrina punta a /cookie", async () => {
    const res = await httpFetch(base + "/");
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(text).toMatch(/<footer class="footer">[\s\S]*href="\/cookie"[\s\S]*<\/footer>/);
  });

  it("il footer del link-in-bio punta a /cookie", async () => {
    const res = await httpFetch(base + "/bio");
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(text).toMatch(/<nav class="bio-footer-links"[\s\S]*href="\/cookie"[\s\S]*<\/nav>/);
  });
});

describe("stile della pagina cookie", () => {
  it("site.css ha le regole della pagina e del banner", () => {
    const site = css("site.css");
    for (const selector of [
      ".page-cookie",
      ".page__inner",
      ".cookie-sezione",
      ".cookie-sezione__azioni",
      ".tabella-cookie",
      ".link-bottone",
      ".cookie-banner",
      ".cookie-banner[hidden]",
      ".cookie-banner--visible",
    ]) {
      expect(site, `manca ${selector} in site.css`).toContain(selector);
    }
  });

  it("su schermo stretto il banner non lascia il testo a 20rem di altezza", () => {
    // In colonna flex-basis diventa altezza: senza il reset il banner cresce
    // fino a 400px e spinge OK e Rimuovi in fondo allo schermo.
    const site = css("site.css");
    expect(site).toMatch(
      /@media \(max-width: 640px\)[\s\S]*\.cookie-banner__text \{\s*flex: 1 1 auto;/,
    );
  });

  it("style.css non duplica le regole del documento cookie", () => {
    // Nessuna pagina dell'area riservata carica /cookie.js: le regole stanno
    // solo in site.css, e questa copia non deve ricomparire.
    const app = css("style.css");
    for (const selector of [".page-cookie", ".cookie-sezione", ".cookie-banner"]) {
      expect(app, `${selector} non deve stare in style.css`).not.toContain(selector);
    }
  });
});

// Il banner è comportamento del browser: qui lo script gira in una finestra
// happy-dom, senza server, così si vede cosa succede alla prima visita e dopo
// un clic su OK.
const BANNER_CODE = readFileSync(new URL("../public/cookie.js", import.meta.url), "utf8");

function apriBanner(
  opzioni: {
    sceltaSalvata?: boolean;
    sessioneAperta?: boolean;
    conControlli?: boolean;
  } = {},
): { window: Window; banner: HTMLElement | null } {
  const window = new Window({ url: "https://example.test/cookie" });
  window.document.body.innerHTML = opzioni.conControlli
    ? '<main id="cookie-root"><button type="button" data-cookie-rivedi>Rivedi</button><button type="button" data-cookie-cancella>Cancella</button></main>'
    : '<main id="cookie-root"></main>';
  if (opzioni.sceltaSalvata) {
    window.localStorage.setItem("cookie_avviso", JSON.stringify({ v: 1, at: 1 }));
  }
  if (opzioni.sessioneAperta) window.document.cookie = "crm_session=abc123; Path=/";
  // Lo script è un IIFE da browser: gli si passano i global della finestra.
  new Function("document", "localStorage", BANNER_CODE)(window.document, window.localStorage);
  return {
    window,
    banner: window.document.getElementById("cookie-banner") as HTMLElement | null,
  };
}

describe("banner dei cookie", () => {
  it("alla prima visita si vede subito", () => {
    const { banner } = apriBanner();
    expect(banner).not.toBeNull();
    expect(banner!.hidden).toBe(false);
    expect(banner!.classList.contains("cookie-banner--visible")).toBe(true);
    expect(banner!.textContent).toContain("Questo sito utilizza cookie tecnici");
  });

  it("«OK» registra la scelta, chiude il banner e non lo fa tornare", () => {
    const { window, banner } = apriBanner();
    (window.document.getElementById("cookie-ok") as unknown as HTMLElement).click();
    expect(banner!.hidden).toBe(true);
    expect(window.document.cookie).toContain("cookie_avviso=");
    expect(window.localStorage.getItem("cookie_avviso")).toContain('"v":1');

    // Ricaricando la pagina la scelta resta: il banner non ricompare.
    const ricarica = apriBanner({ sceltaSalvata: true });
    expect(ricarica.banner!.hidden).toBe(true);
  });

  it("«Rimuovi» compare solo con la sessione aperta e cancella la scelta", () => {
    const anonimo = apriBanner();
    expect(anonimo.window.document.getElementById("cookie-remove")).toBeNull();

    const { window, banner } = apriBanner({ sessioneAperta: true });
    const remove = window.document.getElementById("cookie-remove") as HTMLElement | null;
    expect(remove).not.toBeNull();
    remove!.click();
    expect(banner!.hidden).toBe(true);
    // happy-dom non applica Max-Age=0: si controlla che il valore salvato non
    // ci sia più (nel browser il cookie sparisce del tutto).
    expect(/cookie_avviso=([^;]*)/.exec(window.document.cookie)?.[1] ?? "").toBe("");
    expect(window.localStorage.getItem("cookie_avviso")).toBeNull();
  });

  it("dalla pagina si riapre l'avviso già chiuso", () => {
    const { window, banner } = apriBanner({
      sceltaSalvata: true,
      conControlli: true,
    });
    expect(banner!.hidden).toBe(true);

    (
      window.document.querySelector("[data-cookie-rivedi]") as unknown as HTMLElement
    ).click();
    expect(banner!.hidden).toBe(false);
    expect(banner!.classList.contains("cookie-banner--visible")).toBe(true);
  });

  it("dalla pagina si cancella la scelta e l'avviso torna", () => {
    const { window, banner } = apriBanner({
      sceltaSalvata: true,
      conControlli: true,
    });
    expect(banner!.hidden).toBe(true);

    (
      window.document.querySelector("[data-cookie-cancella]") as unknown as HTMLElement
    ).click();
    expect(/cookie_avviso=([^;]*)/.exec(window.document.cookie)?.[1] ?? "").toBe("");
    expect(window.localStorage.getItem("cookie_avviso")).toBeNull();
    expect(banner!.hidden).toBe(false);
  });

  it("il testo del banner non ha il refuso «sitto»", () => {
    expect(BANNER_CODE).not.toContain("sitto");
  });
});
