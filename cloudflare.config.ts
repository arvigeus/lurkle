import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "lurkle",
    entrypoint: "./server/index.ts",
    compatibilityDate: "2026-12-18",
    // The Worker answers /api only; every other path is a static asset, and
    // unknown paths get index.html so the app's router can handle them.
    env: {
      API_LIMIT: bindings.rateLimit({
        namespace: "18273645",
        simple: { limit: 60, period: 60 },
      }),
    },
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api", "/api/*"],
    },
  }),
});
