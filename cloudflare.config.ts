import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  accountId: "635be30e38a4d8bad0aab0396be7106e",
  worker: defineWorker({
    name: "assdi-sbmc",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-09",
    compatibilityFlags: ["nodejs_compat"],
    observability: {
      enabled: true,
      traces: {
        enabled: true,
      },
    },
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      DB: bindings.d1({ id: "d3baa17d-6c38-49ac-95bf-df5b14effd1c", name: "assdi-sbmc-db" }),
      JWT_SECRET: bindings.secret(),
      QR_HMAC_SECRET: bindings.secret(),
      NEXT_PUBLIC_APP_NAME: bindings.text("ASSDI SBMC Automation System"),
      TZ: bindings.text("Asia/Dhaka"),
    },
  }),
});
