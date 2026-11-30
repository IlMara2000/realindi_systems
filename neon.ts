import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  auth: false,
  functions: {
    // Lettura delle ricevute SdI: lo stesso lavoro di `POST /api/sdi/cron`,
    // con il margine di tempo delle Functions. Codice in functions/sdi-cron.ts.
    sdicron: { name: "Ricevute SdI", source: "./functions/sdi-cron.ts" },
  },
  triggers: {
    // Orario UTC: le ricevute non hanno un'ora del giorno in cui ha senso
    // leggerle.
    "sdi-ogni-mezzora": {
      type: "schedule",
      function: "sdicron",
      cron: "*/30 * * * *",
      functionPath: "/",
    },
  },
});
