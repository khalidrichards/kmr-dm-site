import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./workers/app.ts" with { type: "cf-worker" };
import { HOST } from "./app/lib/site.ts";
import { LOCAL_DATABASE_ID } from "./scripts/database.ts";

export default defineConfig(({ mode }) => ({
  worker: {
    name: "kmr-dm-site",
    compatibilityDate: "2026-12-01",
    entrypoint,
    observability: { enabled: true },
    domains: [HOST, `www.${HOST}`],
    // Kept on so that old links still arrive. workers/app.ts redirects them.
    workersDev: true,
    previewUrls: false,
    env: {
      // The live database is found by name, and created on the first deploy.
      DB: bindings.d1({
        name: "kmr-dm-site",
        id: mode === "production" ? undefined : LOCAL_DATABASE_ID,
      }),
      GM_EMAIL: bindings.secret(),
      RESEND_API_KEY: bindings.secret(),
      DISCORD_WEBHOOK_URL: bindings.secret(),
    },
  },
}));
