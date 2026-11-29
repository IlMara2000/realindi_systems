// Accordo sui cookie (pagina pubblica). Il documento è statico e non richiede
// sessione; l'avviso lo imposta /cookie.js nel browser, non il server, quindi
// qui si controllano pagina, script, CSS e i percorsi che non devono servirla.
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
    // Tabella vera, con le intestazioni di colonna legate alle celle: le
    // etichette visive del telefono sono aria-hidden, quindi non si sentono due
    // volte da un lettore di schermo.
    expect(text).toContain('<table class="tabella-cookie">');
    expect(text).toContain('<caption class="solo-lettori">Cookie tecnici usati dal sito</caption>');
    expect(text).toContain('<th scope="col">Scadenza</th>');
    expect(text).toContain(
      '<span class="tabella-cookie__etichetta" aria-hidden="true">Scadenza</span>',
    );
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

  it("il documento non resta mai in cache", async () => {
    // Il testo cambia quando cambiano i cookie usati: una copia vecchia
    // direbbe cose false, quindi il browser non deve tenerla affatto.
    const res = await httpFetch(base + "/cookie");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("lo script del banner si ricontrolla a ogni visita", async () => {
    // È il caso che ha causato il problema: uno script in cache senza
    // ricontrollo lascia il banner vecchio anche dopo un fix.
    const res = await httpFetch(base + "/cookie.js");
    expect(res.headers.get("cache-control")).toBe("public, max-age=0, must-revalidate");
    expect(res.headers.get("etag")).toBeTruthy();
  });

  it("se lo script non è cambiato risponde 304, senza rimandarlo", async () => {
    const primo = await httpFetch(base + "/cookie.js");
    const etag = primo.headers.get("etag")!;
    await primo.arrayBuffer();

    const secondo = await httpFetch(base + "/cookie.js", {
      headers: { "if-none-match": etag },
    });
    expect(secondo.status).toBe(304);
    expect(await secondo.text()).toBe("");
    // Anche il 304 dichiara la stessa politica: senza, il browser tornerebbe a
    // una copia senza scadenza.
    expect(secondo.headers.get("cache-control")).toBe(
      "public, max-age=0, must-revalidate",
    );
    expect(secondo.headers.get("etag")).toBe(etag);
  });

  it("un ETag diverso riceve lo script completo", async () => {
    const res = await httpFetch(base + "/cookie.js", {
      headers: { "if-none-match": '"versione-vecchia"' },
    });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("cookie-banner");
  });

  it("vercel.json dichiara la stessa cache per lo script", () => {
    // In produzione /cookie.js non passa dalla funzione: lo serve Vercel come
    // file statico, e la cache la decidono gli header di vercel.json.
    const config = JSON.parse(
      readFileSync(new URL("../vercel.json", import.meta.url), "utf8"),
    ) as { headers: { source: string; headers: { key: string; value: string }[] }[] };
    const voce = config.headers.find((h) => h.source === "/cookie.js");
    expect(voce).toBeDefined();
    expect(voce!.headers).toContainEqual({
      key: "Cache-Control",
      value: "public, max-age=0, must-revalidate",
    });
    // Nessuna voce duplicata: due Cache-Control sulla stessa rotta si
    // sovrascriverebbero a vicenda senza un ordine garantito.
    const nomi = voce!.headers.map((h) => h.key.toLowerCase());
    expect(new Set(nomi).size).toBe(nomi.length);
  });

  it("la sezione «Preferenze» dice dove compare l'avviso e come richiamarlo", async () => {
    const text = await (await httpFetch(base + "/cookie")).text();
    // Il testo va a capo nell'HTML: si confronta con gli spazi normalizzati.
    const sezione = text
      .match(/<h2 class="cookie-sezione__titolo">3\. Preferenze<\/h2>([\s\S]*?)<\/section>/)?.[1]
      ?.replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ");
    expect(sezione).toBeDefined();
    // Su /cookie l'avviso non si apre da solo: qui si spiega dove compare e
    // che il bottone «Rivedi l'avviso» lo richiama.
    expect(sezione).toContain("alla prima visita della vetrina e del link in bio");
    expect(sezione).toContain("resta chiuso e si richiama con «Rivedi l'avviso»");
    // Anche il tema salvato in localStorage fa parte dell'inventario.
    expect(sezione).toContain("chiave theme");
  });

  it("la tabella elenca entrambi i cookie tecnici", async () => {
    const text = await (await httpFetch(base + "/cookie")).text();
    expect(text).toContain('<span class="tabella-cookie__nome">crm_session</span>');
    expect(text).toContain('<span class="tabella-cookie__nome">cookie_avviso</span>');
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

  it("la vetrina e il link-in-bio caricano il banner", async () => {
    // Senza questi due tag l'avviso vivrebbe solo dentro il documento che lo
    // spiega: deve comparire alla prima visita delle pagine pubbliche.
    for (const path of ["/", "/bio"]) {
      const res = await httpFetch(base + path);
      expect(await res.text(), path).toContain('<script src="/cookie.js"></script>');
    }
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
      ".tabella-cookie__etichetta",
      ".solo-lettori",
      ".link-bottone",
      ".link-bottone:focus-visible",
      ".link-bottone:disabled",
      ".cookie-banner",
      ".cookie-banner[hidden]",
      ".cookie-banner--visible",
    ]) {
      expect(site, `manca ${selector} in site.css`).toContain(selector);
    }
  });

  it("il contorno di fuoco dei bottoni resta leggibile anche a tema chiaro", () => {
    // Il contorno è un colore pieno, non la sola ombra: sul tema chiaro deve
    // usare l'accento scuro, che si stacca dal fondo quasi bianco del banner.
    const site = css("site.css");
    expect(site).toMatch(
      /\.link-bottone:focus-visible \{\s*outline: 2px solid var\(--accent-ink\);\s*outline-offset: 3px;/,
    );
    const radice = site.match(/:root \{([\s\S]*?)\}/)?.[1] ?? "";
    expect(radice).toContain("--accent-ink: #b4490a");
  });

  it("su schermo stretto il banner resta compatto e la tabella si impila", () => {
    // In colonna flex-basis diventa altezza: senza il reset il banner cresce
    // fino a 400px e spinge OK in fondo allo schermo. La tabella a quattro
    // colonne, stretta, mostrava solo le prime due e uno scorrimento laterale.
    const site = css("site.css");
    expect(site).toMatch(
      /@media \(max-width: 640px\)[\s\S]*\.cookie-banner__text \{\s*flex: 1 1 auto;/,
    );
    // Sul telefono l'intestazione esce dallo schermo ma resta nel documento:
    // `display: none` la toglierebbe anche ai lettori di schermo.
    expect(site).toMatch(
      /@media \(max-width: 640px\)[\s\S]*\.tabella-cookie__intestazione \{\s*position: absolute;/,
    );
    expect(site).toMatch(
      /@media \(max-width: 640px\)[\s\S]*\.tabella-cookie__riga td \{\s*padding: 0;/,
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
    conControlli?: boolean;
    url?: string;
  } = {},
): { window: Window; banner: HTMLElement | null } {
  const window = new Window({ url: opzioni.url ?? "https://example.test/cookie" });
  window.document.body.innerHTML = opzioni.conControlli
    ? '<main id="cookie-root"><button type="button" data-cookie-rivedi>Rivedi</button><button type="button" data-cookie-cancella>Cancella</button></main>'
    : '<main id="cookie-root"></main>';
  if (opzioni.sceltaSalvata) {
    window.localStorage.setItem("cookie_avviso", "1");
  }
  // Lo script è un IIFE da browser: gli si passano i global della finestra.
  new Function("document", "localStorage", BANNER_CODE)(window.document, window.localStorage);
  return {
    window,
    banner: window.document.getElementById("cookie-banner") as HTMLElement | null,
  };
}

describe("banner dei cookie", () => {
  it("alla prima visita si vede subito sulle pagine pubbliche", () => {
    const { window, banner } = apriBanner({ url: "https://example.test/" });
    expect(banner).not.toBeNull();
    expect(banner!.hidden).toBe(false);
    expect(banner!.classList.contains("cookie-banner--visible")).toBe(true);
    expect(banner!.textContent).toContain("Questo sito utilizza cookie tecnici");
    // Il margine in fondo tiene footer e bottoni fuori da sotto il banner.
    expect(window.document.body.classList.contains("cookie-avviso-aperto")).toBe(true);
  });

  it("il banner è l'ultimo elemento del body, dopo il salto al contenuto", () => {
    // L'ordine del DOM è l'ordine del Tab: in cima al body «OK» sarebbe il
    // primo bersaglio della tastiera, prima di «Vai al contenuto».
    const { window, banner } = apriBanner({ url: "https://example.test/" });
    expect(window.document.body.lastElementChild).toBe(banner);
  });

  it("«Rivedi l'avviso» è spento finché l'avviso è aperto", () => {
    const { window, banner } = apriBanner({
      sceltaSalvata: true,
      conControlli: true,
    });
    const rivedi = window.document.querySelector(
      "[data-cookie-rivedi]",
    ) as unknown as HTMLButtonElement;
    expect(rivedi.disabled).toBe(false);

    rivedi.click();
    expect(banner!.hidden).toBe(false);
    expect(rivedi.disabled).toBe(true);

    // Chiuso l'avviso, il bottone torna disponibile per riaprirlo.
    (window.document.getElementById("cookie-ok") as unknown as HTMLElement).click();
    expect(banner!.hidden).toBe(true);
    expect(rivedi.disabled).toBe(false);
  });

  it("«Rivedi l'avviso» porta il fuoco dentro l'avviso, non sul body", () => {
    // Spegnendo il bottone il fuoco si perdeva e cadeva sul body: da tastiera
    // non restava nessun punto da cui continuare.
    const { window, banner } = apriBanner({
      sceltaSalvata: true,
      conControlli: true,
    });
    const rivedi = window.document.querySelector(
      "[data-cookie-rivedi]",
    ) as unknown as HTMLButtonElement;
    rivedi.focus();
    rivedi.click();

    expect(banner!.hidden).toBe(false);
    expect(window.document.activeElement).toBe(
      window.document.getElementById("cookie-ok"),
    );
  });

  it("alla prima visita l'avviso si apre senza rubare il fuoco", () => {
    // Il fuoco entra nell'avviso solo quando lo chiede un clic: alla prima
    // visita spostarlo fermerebbe chi sta già leggendo la pagina.
    const { window } = apriBanner({ url: "https://example.test/" });
    expect(window.document.activeElement).toBe(window.document.body);
  });

  it("«OK» registra la scelta, chiude il banner e non lo fa tornare", () => {
    const { window, banner } = apriBanner({ url: "https://example.test/" });
    (window.document.getElementById("cookie-ok") as unknown as HTMLElement).click();
    expect(banner!.hidden).toBe(true);
    expect(window.document.body.classList.contains("cookie-avviso-aperto")).toBe(false);
    expect(window.document.cookie).toContain("cookie_avviso=");
    expect(window.localStorage.getItem("cookie_avviso")).toBe("1");

    // Ricaricando la pagina la scelta resta: il banner non ricompare.
    const ricarica = apriBanner({ sceltaSalvata: true });
    expect(ricarica.banner!.hidden).toBe(true);
  });

  it("sul documento /cookie l'avviso non si apre da solo", () => {
    const { window, banner } = apriBanner();
    expect(banner!.hidden).toBe(true);
    expect(banner!.classList.contains("cookie-banner--visible")).toBe(false);
    expect(window.document.body.classList.contains("cookie-avviso-aperto")).toBe(false);
  });

  it("il banner ha solo «OK», senza un «Rimuovi» che non può rimuovere nulla", () => {
    // Con una scelta salvata il banner è chiuso, quindi un Remove nel banner
    // non avrebbe mai niente da cancellare: l'azione vive solo nella pagina.
    const { window, banner } = apriBanner();
    expect(window.document.getElementById("cookie-remove")).toBeNull();
    expect(banner!.querySelectorAll("button")).toHaveLength(1);
    expect(banner!.textContent).not.toContain("Rimuovi");
  });

  it("sulla pagina /cookie il banner non rimanda a se stesso", () => {
    const { window } = apriBanner();
    expect(
      window.document.querySelector('#cookie-banner a[href="/cookie"]'),
    ).toBeNull();
  });

  it("sulle altre pagine il banner rimanda al documento", () => {
    const { window } = apriBanner({ url: "https://example.test/" });
    expect(
      window.document.querySelector('#cookie-banner a[href="/cookie"]'),
    ).not.toBeNull();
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
