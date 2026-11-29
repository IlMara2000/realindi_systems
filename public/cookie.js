// REALINDI SYSTEMS — avviso sui cookie delle pagine pubbliche: vetrina,
// link in bio e documento cookie.
//
// Banner informativo, non un modulo di consenso: l'unico cookie che il sito
// imposta è quello di sessione (crm_session), tecnico, che il browser invia
// già quando l'utente entra nell'area riservata. «Accetta/Rifiuta» non
// avrebbe significato qui: l'avviso dice che quel cookie esiste e ricorda di
// essere stato letto.
//
// Regole:
//   - senza una scelta salvata il banner si vede subito, alla prima visita;
//   - «OK» registra la scelta e il banner non ricompare più;
//   - nella pagina /cookie i due bottoni della sezione «Preferenze» riaprono
//     l'avviso o cancellano la scelta, senza dipendere dalla sessione.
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
    // Sulla pagina /cookie il rimando al documento sarebbe un link a se stessa.
    const linkDocumento =
      document.location.pathname === "/cookie"
        ? ""
        : '<a href="/cookie" class="link-bottone link-bottone--ghost">Leggi le preferenze</a>';

    return `
      <div id="cookie-banner" class="cookie-banner" role="region" aria-label="Avviso sui cookie" hidden>
        <div class="cookie-banner__body">
          <p class="cookie-banner__text">
            <span class="cookie-banner__mark">ATTENZIONE</span>
            Questo sito utilizza cookie tecnici indispensabili per il funzionamento
            della sessione e per i servizi richiesti esplicitamente dall'utente.
            Nessun cookie non necessario è impostato finché non c'è una richiesta
            esplicita di un servizio accessorio.
            ${linkDocumento}
          </p>
          <div class="cookie-banner__actions">
            <button type="button" class="link-bottone" id="cookie-ok">OK</button>
          </div>
        </div>
      </div>`;
  }

  // La classe sul body riserva spazio in fondo: il banner è fisso e senza
  // quel margine coprirebbe footer e ultimi bottoni della pagina.
  function show() {
    const el = document.getElementById("cookie-banner");
    document.body.classList.add("cookie-avviso-aperto");
    el.hidden = false;
    el.classList.add("cookie-banner--visible");
  }

  function hide() {
    const el = document.getElementById("cookie-banner");
    document.body.classList.remove("cookie-avviso-aperto");
    el.hidden = true;
    el.classList.remove("cookie-banner--visible");
  }

  if (typeof document === "undefined" || !document.body) return;

  // La scelta va letta prima di scrivere il markup: `remember` cambia il cookie.
  const sceltaGiaSalvata = hasChoice();
  document.body.insertAdjacentHTML("afterbegin", bannerHtml());

  document.getElementById("cookie-ok").addEventListener("click", () => {
    remember();
    hide();
  });

  // Controlli della pagina /cookie: restano raggiungibili anche dopo «OK»,
  // quando il banner è chiuso, e non richiedono una sessione aperta.
  const rivedi = document.querySelector("[data-cookie-rivedi]");
  if (rivedi) rivedi.addEventListener("click", show);

  const cancella = document.querySelector("[data-cookie-cancella]");
  if (cancella) {
    cancella.addEventListener("click", () => {
      forget();
      // Senza scelta salvata l'avviso torna visibile, come alla prima visita.
      show();
    });
  }

  // Prima visita (o scelta cancellata): l'avviso si vede subito.
  if (!sceltaGiaSalvata) show();
})();
