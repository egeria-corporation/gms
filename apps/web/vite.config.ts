import react from "@vitejs/plugin-react";
import { i18nCatalogs } from "@gms/i18n/vite";
import { defineConfig, loadEnv } from "vite";
import { staticAssetHeaders } from "./build/headers.ts";
import { assertProductionConfig } from "./src/productionEnv.ts";

/** File env, then the process env. A variable already set (CI, Playwright) wins, as Vite itself does. */
function publicEnv(mode: string): Record<string, string> {
  const merged: Record<string, string> = { ...loadEnv(mode, process.cwd(), "VITE_") };
  for (const [key, value] of Object.entries(process.env)) {
    if (key.startsWith("VITE_") && value !== undefined) merged[key] = value;
  }
  return merged;
}

export default defineConfig(({ mode }) => {
  const env = publicEnv(mode);
  assertProductionConfig(mode, env);
  return {
    // i18nCatalogs: messages are parsed at build time, so the browser never loads the message parser (docs/i18n.md).
    plugins: [i18nCatalogs(), react(), staticAssetHeaders(env)],
    server: { port: 5173, strictPort: true },
    build: { sourcemap: false, target: "es2022" },
  };
});
