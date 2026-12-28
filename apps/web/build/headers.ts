// SPDX-License-Identifier: AGPL-3.0-only
// Emits `_headers` for Workers static assets, with a Content-Security-Policy built from the
// build-time environment (same approach as Passport's web app).
import type { Plugin } from "vite";

/** Origin of a configured URL, or null when unset or invalid. Only http(s) origins reach the CSP. */
function originOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.origin : null;
  } catch {
    return null;
  }
}

/** The build-time values that switch on "Export to Drive" (the Google Picker). Both must be set. */
export interface GooglePickerEnv {
  apiKey?: string | undefined;
  clientId?: string | undefined;
}
export const pickerConfigured = (g: GooglePickerEnv | undefined): boolean => !!g?.apiKey?.trim() && !!g?.clientId?.trim();

/**
 * What the Google Picker adds, and nothing wider. Scripts: the Google API loader (which fetches
 * the Picker module from the same origin) and the Google Identity Services client, used for a
 * short-lived `drive.file` token. Frames: the Picker itself, served from docs.google.com, and the
 * Identity Services frame. Identity Services also needs its own stylesheet and endpoint.
 */
const PICKER = {
  script: ["https://apis.google.com", "https://accounts.google.com/gsi/client"],
  style: ["https://accounts.google.com/gsi/style"],
  frame: ["https://docs.google.com", "https://accounts.google.com/gsi/"],
  connect: ["https://accounts.google.com/gsi/"],
};

/**
 * What the Userback feedback widget adds, only when VITE_USERBACK_TOKEN is set. One list per
 * directive so each is easy to adjust. Images already allow any https origin; `frame-src` stays
 * 'none'. Checked against gms.opengrants.io on 2026-11-13: the widget positions its button with
 * inline <style> elements, and without 'unsafe-inline' for styles the button fell to the bottom of
 * the page instead of the corner. Scripts stay strict ('self' plus static.userback.io only); the app
 * itself sets styles through React, which this directive never blocked.
 */
export const USERBACK = {
  script: ["https://static.userback.io"],
  connect: ["https://api.userback.io", "https://events.userback.io", "https://static.userback.io"],
  style: ["https://static.userback.io", "'unsafe-inline'"],
  font: ["https://static.userback.io"],
};
export const userbackConfigured = (token: string | undefined): boolean => !!token?.trim();

/**
 * What Google Analytics 4 adds, only when VITE_GA4_MEASUREMENT_ID is a G- id. The loader is
 * first-party (`apps/web/src/lib/ga4.ts`): it inserts the external gtag.js tag and calls `gtag`
 * itself, so `script-src` stays free of `'unsafe-inline'`. Hits go to Google Analytics; `img-src`
 * already allows any https origin, so image beacons need no extra entry. Ads, Tag Manager preview
 * and `'unsafe-eval'` stay off.
 */
export const GA4 = {
  script: ["https://www.googletagmanager.com"],
  connect: [
    "https://www.googletagmanager.com",
    "https://www.google-analytics.com",
    "https://*.google-analytics.com",
    "https://analytics.google.com",
    "https://*.analytics.google.com",
    // Collect endpoints Google documents for GA4 even when Ads is not linked.
    "https://www.google.com",
    // Checked against a local build of G-3PL114JXKN on 2026-12-28: gtag.js also posts to this host.
    "https://stats.g.doubleclick.net",
  ],
};
export const ga4Configured = (measurementId: string | undefined): boolean => /^G-[A-Z0-9]+$/i.test(measurementId?.trim() ?? "");

/**
 * The GMS web app talks to its own API Worker and to the Supabase project (Auth, and Realtime over
 * WebSocket for presence in the application editor); it navigates to Passport, which needs no CSP
 * entry. Scripts and fonts are first-party only. Styles are first-party; React writes `style`
 * through the DOM, which a CSP does not govern, so 'unsafe-inline' is not needed. Images may come
 * from any https origin because a funder's logo is a URL they choose. Nothing may frame the app
 * (the apply widget under EMBED_PATHS has its own policy, below), and the app frames nothing,
 * unless the Google Picker is configured: then, and only then, the Google origins in PICKER are
 * added.
 * Likewise the Userback origins are added only when a Userback token is configured, and the
 * Google Analytics origins only when a GA4 measurement id is configured.
 */
export function contentSecurityPolicy(apiBaseUrl: string | undefined, supabaseUrl: string | undefined, google?: GooglePickerEnv, userbackToken?: string, ga4MeasurementId?: string): string {
  return policy(apiBaseUrl, supabaseUrl, google, userbackToken, ga4MeasurementId, "'none'");
}

/**
 * The apply widget's pages, which a funder frames on its own site. Only these may be framed, by any
 * site; every other path keeps `frame-ancestors 'none'` and `X-Frame-Options: DENY`.
 */
export const EMBED_PATHS = "/embed/*";

/**
 * The widget's policy: the app's own without the Picker, Userback or Google Analytics origins (the
 * widget loads none of them), and `frame-ancestors *` so any site can show it. It needs no cookies
 * and no sign-in.
 */
export function embedContentSecurityPolicy(apiBaseUrl: string | undefined, supabaseUrl: string | undefined): string {
  return policy(apiBaseUrl, supabaseUrl, undefined, undefined, undefined, "*");
}

function policy(apiBaseUrl: string | undefined, supabaseUrl: string | undefined, google: GooglePickerEnv | undefined, userbackToken: string | undefined, ga4MeasurementId: string | undefined, frameAncestors: "'none'" | "*"): string {
  const picker = pickerConfigured(google);
  const ub = userbackConfigured(userbackToken);
  const ga = ga4Configured(ga4MeasurementId);
  const api = originOf(apiBaseUrl);
  const supabase = originOf(supabaseUrl);
  const realtime = supabase ? supabase.replace(/^http/, "ws") : null;
  const connect = ["'self'", api, supabase, realtime, ...(picker ? PICKER.connect : []), ...(ub ? USERBACK.connect : []), ...(ga ? GA4.connect : [])].filter((o): o is string => o !== null);
  const backends = [api, supabase].filter((o): o is string => o !== null);
  // Only upgrade when every backend is https; an http backend (local development) would break.
  const allHttps = backends.length > 0 && backends.every((o) => o.startsWith("https://"));
  return [
    "default-src 'self'",
    `script-src ${["'self'", ...(picker ? PICKER.script : []), ...(ub ? USERBACK.script : []), ...(ga ? GA4.script : [])].join(" ")}`,
    `style-src ${["'self'", ...(picker ? PICKER.style : []), ...(ub ? USERBACK.style : [])].join(" ")}`,
    "img-src 'self' data: https:",
    `font-src ${["'self'", ...(ub ? USERBACK.font : [])].join(" ")}`,
    `connect-src ${connect.join(" ")}`,
    `frame-src ${picker ? PICKER.frame.join(" ") : "'none'"}`,
    `frame-ancestors ${frameAncestors}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(allHttps ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

export function headersFile(apiBaseUrl: string | undefined, supabaseUrl: string | undefined, google?: GooglePickerEnv, userbackToken?: string, ga4MeasurementId?: string): string {
  return [
    "/*",
    `  Content-Security-Policy: ${contentSecurityPolicy(apiBaseUrl, supabaseUrl, google, userbackToken, ga4MeasurementId)}`,
    "  X-Frame-Options: DENY",
    "  X-Content-Type-Options: nosniff",
    // The OAuth consent screen and invitation links carry a token in the query string; never leak it via Referer.
    "  Referrer-Policy: no-referrer",
    "  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    // Google's sign-in opens a pop-up that must hand its answer back to this window; that needs the
    // looser opener policy. Without the Picker the app stays fully isolated.
    `  Cross-Origin-Opener-Policy: ${pickerConfigured(google) ? "same-origin-allow-popups" : "same-origin"}`,
    "  Strict-Transport-Security: max-age=31536000; includeSubDomains",
    // Cloudflare applies every rule whose path matches the request, in file order: this one comes
    // after "/*", so it removes that rule's framing headers ("! Name") and sets its own policy.
    EMBED_PATHS,
    "  ! Content-Security-Policy",
    "  ! X-Frame-Options",
    `  Content-Security-Policy: ${embedContentSecurityPolicy(apiBaseUrl, supabaseUrl)}`,
    "/assets/*",
    "  Cache-Control: public, max-age=31536000, immutable",
    "/fonts/*",
    "  Cache-Control: public, max-age=31536000, immutable",
    "",
  ].join("\n");
}

/** Vite plugin: writes `dist/_headers` at build time. */
export function staticAssetHeaders(env: Record<string, string>): Plugin {
  return {
    name: "gms-static-asset-headers",
    apply: "build",
    generateBundle() {
      // Mock mode (same rule as src/env.ts) never loads the widget or Analytics, so it never gets their origins either.
      const mock = env.VITE_USE_MOCKS !== "false" || !env.VITE_API_BASE_URL?.trim() || !env.VITE_SUPABASE_URL?.trim();
      this.emitFile({
        type: "asset",
        fileName: "_headers",
        source: headersFile(
          env.VITE_API_BASE_URL,
          env.VITE_SUPABASE_URL,
          { apiKey: env.VITE_GOOGLE_PICKER_API_KEY, clientId: env.VITE_GOOGLE_OAUTH_CLIENT_ID },
          mock ? undefined : env.VITE_USERBACK_TOKEN,
          mock ? undefined : env.VITE_GA4_MEASUREMENT_ID,
        ),
      });
    },
  };
}
