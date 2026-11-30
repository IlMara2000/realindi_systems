// Lettura periodica delle ricevute SdI, come Neon Function.
//
// Il giro è lungo — aprire la PEC via IMAP, scaricare gli allegati,
// confrontarli con le fatture — e su Vercel sbatteva contro il tetto di tempo
// della richiesta: qui il margine è di 15 minuti e il calcolo gira nella
// regione del database. `parseTriggerDelivery` verifica che la chiamata arrivi
// davvero da un trigger (il proxy toglie gli header a chi chiama da fuori), e
// la logica non è duplicata: `configurata()` e `aggiornaEsiti()` arrivano da
// src/sdi.ts, le stesse funzioni della rotta HTTP del gestionale.
import { parseTriggerDelivery } from "@neon/functions/triggers";
import { aggiornaEsiti, configurata } from "../src/sdi.js";

export default {
  async fetch(request: Request): Promise<Response> {
    const parsed = await parseTriggerDelivery(request);
    if (!parsed.ok) {
      // `invalid_body` è una richiesta malformata, il resto è autenticazione.
      return new Response(parsed.error, { status: parsed.error === "invalid_body" ? 400 : 401 });
    }

    const invocation = parsed.invocation;
    // Qui arriva solo il trigger schedulato: un altro tipo sarebbe un errore
    // di configurazione.
    if (invocation.type !== "schedule") {
      return Response.json({ ok: false, error: "trigger non schedulato" }, { status: 400 });
    }

    try {
      // PEC non collegata: non è un guasto. La riga di log serve a distinguere
      // «il trigger non parte» da «parte e non c'è niente da leggere».
      if (!(await configurata())) {
        console.log(`ricevute SdI: giro ${invocation.invocationId}, PEC non collegata`);
        return Response.json({
          ok: true,
          skipped: "not_configured",
          invocationId: invocation.invocationId,
        });
      }

      const esiti = await aggiornaEsiti();
      console.log(
        `ricevute SdI: giro ${invocation.invocationId}, aggiornate ${esiti.updated}, ` +
          `senza fattura ${esiti.ignorate}, superate ${esiti.superate}`,
      );
      return Response.json({
        ok: true,
        invocationId: invocation.invocationId,
        scheduledAt: invocation.data.scheduledAt,
        ...esiti,
      });
    } catch (err) {
      // Il messaggio può contenere l'host della PEC, mai la password: lo stato
      // lo registra già `aggiornaEsiti` su `sdi_sync`.
      return Response.json(
        {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
          invocationId: invocation.invocationId,
        },
        { status: 500 },
      );
    }
  },
};
