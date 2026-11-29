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
//   - senza una scelta salvata il banner si vede subito sulle pagine
//     pubbliche, tranne il documento /cookie che lo spiega: lì resta chiuso;
//   - «OK» registra la scelta e il banner non ricompare più;
//   - nella pagina /cookie i due bottoni della sezione «Preferenze» riaprono
//     l'avviso o cancellano la scelta, senza dipendere dalla sessione.
//
// La scelta sta in due posti, per essere recuperabile anche dove localStorage
// è irraggiungibile (navigazione privata, contesti che lo bloccano):
//   cookie_avviso — valore «1», Max-Age 2592000 (30 giorni), SameSite=Lax
//   localStorage   — stessa chiave, valore «1», senza scadenza
//
// crm_session è del server (src/db.ts sessionCookie): HttpOnly,
// SameSite=Strict, Max-Age 43200 (12 ore). Questo script non lo tocca.

(function initCookieBanner() {
  const STORAGE_KEY = "cookie_avviso";
  const MAX_AGE = 2592000;
  // Sul documento che spiega i cookie l'avviso non si apre da solo: coprirebbe
  // la pagina che lo descrive e il bottone «Rivedi l'avviso» non farebbe nulla.
  const sullaPaginaCookie = document.location.pathname === "/cookie";

  /** Basta la presenza della voce: il valore non serve a nessuno. */
  function hasChoice() {
    const nelCookie = document.cookie
      .split(";")
      .some((c) => c.trim().startsWith(STORAGE_KEY + "="));
    let nelloStorage = false;
    try {
      nelloStorage = localStorage.getItem(STORAGE_KEY) !== null;
    } catch {
      // localStorage bloccato: vale solo il cookie.
    }
    return nelCookie || nelloStorage;
  }

  /** Registra che l'avviso è stato letto: da qui in poi il banner resta chiuso. */
  function remember() {
    document.cookie =
      STORAGE_KEY + "=1; Max-Age=" + MAX_AGE + "; Path=/; SameSite=Lax";
    try {
      localStorage.setItem(STORAGE_KEY, "1");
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
    const linkDocumento = sullaPaginaCookie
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

  // Il bottone della pagina /cookie che riporta l'avviso in vista. Serve a
  // spegnerlo mentre l'avviso è aperto, dove un secondo clic non farebbe nulla.
  let bottoneRivedi = null;

  // La classe sul body riserva spazio in fondo: il banner è fisso e senza
  // quel margine coprirebbe footer e ultimi bottoni della pagina.
  function show(opzioni) {
    const el = document.getElementById("cookie-banner");
    document.body.classList.add("cookie-avviso-aperto");
    el.hidden = false;
    el.classList.add("cookie-banner--visible");
    if (bottoneRivedi) bottoneRivedi.disabled = true;
    // Aperto da «Rivedi l'avviso», il bottone appena spento perdeva anche il
    // fuoco, che finiva sul body: chi usa la tastiera restava senza punto di
    // ripresa. Il fuoco entra nell'avviso, sull'unico bottone che ha.
    if (opzioni && opzioni.focus) el.querySelector("button").focus();
  }

  function hide() {
    const el = document.getElementById("cookie-banner");
    document.body.classList.remove("cookie-avviso-aperto");
    el.hidden = true;
    el.classList.remove("cookie-banner--visible");
    if (bottoneRivedi) bottoneRivedi.disabled = false;
  }

  if (typeof document === "undefined" || !document.body) return;

  // La scelta va letta prima di scrivere il markup: `remember` cambia il cookie.
  const sceltaGiaSalvata = hasChoice();
  // In fondo al body, non in cima: l'ordine del DOM è l'ordine del Tab, e il
  // primo Tab deve arrivare al salto «Vai al contenuto», non a «OK».
  document.body.insertAdjacentHTML("beforeend", bannerHtml());

  document.getElementById("cookie-ok").addEventListener("click", () => {
    remember();
    hide();
  });

  // Controlli della pagina /cookie: restano raggiungibili anche dopo «OK»,
  // quando il banner è chiuso, e non richiedono una sessione aperta.
  bottoneRivedi = document.querySelector("[data-cookie-rivedi]");
  if (bottoneRivedi) bottoneRivedi.addEventListener("click", () => show({ focus: true }));

  const cancella = document.querySelector("[data-cookie-cancella]");
  if (cancella) {
    cancella.addEventListener("click", () => {
      forget();
      // Senza scelta salvata l'avviso torna visibile, come alla prima visita.
      show();
    });
  }

  // Prima visita (o scelta cancellata): l'avviso si vede subito sulle pagine
  // pubbliche. Sul documento /cookie resta chiuso e si richiama dal bottone.
  if (!sceltaGiaSalvata && !sullaPaginaCookie) show();
})();
