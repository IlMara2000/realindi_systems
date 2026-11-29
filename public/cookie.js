// REALINDI SYSTEMS — avviso sui cookie (pagina pubblica).
//
// Banner informativo, non un modulo di consenso: sulla pagina pubblica l'unico
// cookie non necessario è quello di sessione (crm_session), che il browser
// invia già quando l'utente entra nell'area riservata, quindi «Accetta/Rifiuta»
// non avrebbe significato qui. L'avviso serve a dire che il cookie esiste e a
// ricordare che è stato letto.
//
// Regole:
//   - senza una scelta salvata il banner si vede subito, alla prima visita;
//   - «OK» registra la scelta e il banner non ricompare più;
//   - «Rimuovi» nel banner (solo con sessione aperta) cancella la scelta;
//   - nella pagina /cookie i due bottoni della sezione «Preferenze» fanno la
//     stessa cosa senza dipendere dalla sessione: «Rivedi l'avviso» riapre il
//     banner, «Cancella la scelta salvata» la toglie dal browser.
//
// La scelta sta in due posti, per essere recuperabile anche dove localStorage
// è irraggiungibile (navigazione privata, contesti che lo bloccano):
//   cookie_avviso — {"v":1,"at":<epoch>}, Max-Age 2592000 (30 giorni), SameSite=Lax
//   localStorage   — stesso contenuto, senza scadenza
//
// crm_session è del server (src/db.ts sessionCookie): HttpOnly,
// SameSite=Strict, Max-Age 43200 (12 ore). Questo script non lo tocca.

(function initCookieBanner() {
  const STORAGE_KEY = "cookie_avviso";
  const MAX_AGE = 2592000;

  function readCookie(name) {
    const match = document.cookie
      .split(";")
      .map((c) => c.trim())
      .find((c) => c.startsWith(name + "="));
    return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
  }

  function readStored() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed.at === "number" ? parsed : null;
    } catch {
      return null;
    }
  }

  function hasChoice() {
    return readCookie(STORAGE_KEY) !== null || readStored() !== null;
  }

  /** Registra che l'avviso è stato letto: da qui in poi il banner resta chiuso. */
  function remember() {
    const payload = { v: 1, at: Math.floor(Date.now() / 1000) };
    document.cookie =
      STORAGE_KEY +
      "=" +
      encodeURIComponent(JSON.stringify(payload)) +
      "; Max-Age=" +
      MAX_AGE +
      "; Path=/; SameSite=Lax";
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // localStorage pieno o bloccato: il cookie basta a ricordare la scelta.
    }
  }

  function forget() {
    // Max-Age=0 è la cancellazione prevista dallo standard; Expires copre i
    // browser più vecchi che la ignorano.
    document.cookie =
      STORAGE_KEY +
      "=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/; SameSite=Lax";
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Se la voce resta, il banner resterà chiuso: meglio un avviso in meno
      // che un errore nella console.
    }
  }

  function bannerHtml() {
    const azioni = [
      '<button type="button" class="link-bottone" id="cookie-ok">OK</button>',
    ];
    // Solo chi ha una sessione aperta può togliere l'avviso già salvato.
    if (readCookie("crm_session") !== null) {
      azioni.push(
        '<button type="button" class="link-bottone link-bottone--danger" id="cookie-remove">Rimuovi</button>',
      );
    }

    return `
      <div id="cookie-banner" class="cookie-banner" role="region" aria-label="Avviso sui cookie" hidden>
        <div class="cookie-banner__body">
          <p class="cookie-banner__text">
            <span class="cookie-banner__mark">ATTENZIONE</span>
            Questo sito utilizza cookie tecnici indispensabili per il funzionamento
            della sessione e per i servizi richiesti esplicitamente dall'utente.
            Nessun cookie non necessario è impostato finché non c'è una richiesta
            esplicita di un servizio accessorio.
            <a href="/cookie" class="link-bottone link-bottone--ghost">Leggi le preferenze</a>
          </p>
          <div class="cookie-banner__actions">${azioni.join(" ")}</div>
        </div>
      </div>`;
  }

  function banner() {
    return document.getElementById("cookie-banner");
  }

  function show() {
    const el = banner();
    if (!el) return;
    el.hidden = false;
    el.setAttribute("aria-hidden", "false");
    el.classList.add("cookie-banner--visible");
  }

  function hide() {
    const el = banner();
    if (!el) return;
    el.hidden = true;
    el.setAttribute("aria-hidden", "true");
    el.classList.remove("cookie-banner--visible");
  }

  if (typeof document === "undefined" || !document.body) return;

  // La scelta va letta prima di scrivere il markup: `remember` cambia il cookie.
  const sceltaGiaSalvata = hasChoice();
  document.body.insertAdjacentHTML("afterbegin", bannerHtml());

  const ok = document.getElementById("cookie-ok");
  if (ok) {
    ok.addEventListener("click", () => {
      remember();
      hide();
    });
  }

  const remove = document.getElementById("cookie-remove");
  if (remove) {
    remove.addEventListener("click", () => {
      forget();
      hide();
    });
  }

  // Controlli della pagina /cookie: restano raggiungibili anche dopo «OK»,
  // quando il banner è chiuso, e non richiedono una sessione aperta.
  const rivedi = document.querySelector("[data-cookie-rivedi]");
  if (rivedi) {
    rivedi.addEventListener("click", () => show());
  }

  const cancella = document.querySelector("[data-cookie-cancella]");
  if (cancella) {
    cancella.addEventListener("click", () => {
      forget();
      // La scelta non c'è più: l'avviso torna visibile, come alla prima visita.
      show();
    });
  }

  // Prima visita (o scelta cancellata): l'avviso si vede subito.
  if (sceltaGiaSalvata) hide();
  else show();
})();
