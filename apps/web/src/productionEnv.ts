// SPDX-License-Identifier: AGPL-3.0-only
// A production bundle must not fall back to the fixture workspaces. Dev and test still do
// (apps/web/src/env.ts): a fresh clone runs with `pnpm dev:web` and nothing else configured.

/**
 * Throws when a production build would ship without an API, unless demo data was asked for
 * explicitly with VITE_USE_MOCKS=true.
 */
export function assertProductionConfig(mode: string, env: { VITE_USE_MOCKS?: string; VITE_API_BASE_URL?: string; VITE_SUPABASE_URL?: string }): void {
  if (mode !== "production") return;
  if (env.VITE_USE_MOCKS === "true") return;
  const missing = (["VITE_API_BASE_URL", "VITE_SUPABASE_URL"] as const).filter((key) => !(env[key] ?? "").trim());
  if (missing.length === 0) return;
  throw new Error(
    `Production build is missing ${missing.join(" and ")}. Set them, or set VITE_USE_MOCKS=true to ship the demo. A production build will not silently fall back to demo data.`,
  );
}
