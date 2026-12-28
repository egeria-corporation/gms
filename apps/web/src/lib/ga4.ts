// SPDX-License-Identifier: AGPL-3.0-only
// Google Analytics 4. Off unless VITE_GA4_MEASUREMENT_ID is a `G-` id at build time, and never in
// mock mode. The hosted OpenGrants build sets `G-3PL114JXKN`. The loader is first-party so the
// Content-Security-Policy can allow gtag.js without `'unsafe-inline'`. Page views are sent on
// each client-side route change; invitation tokens, OAuth codes and other secrets in the address
// are stripped first. No user id, email or other person data is sent.

export const GA4_SCRIPT_ORIGIN = "https://www.googletagmanager.com";
export const GA4_SCRIPT_ID = "gms-ga4";

/** Query keys that must never reach Analytics: invitation tokens, OAuth codes, session material. */
const SECRET_QUERY = new Set(["token", "code", "state", "nonce", "access_token", "refresh_token", "id_token", "req"]);

export const ga4Active = (cfg: { measurementId: string; useMocks: boolean }): boolean => /^G-[A-Z0-9]+$/i.test(cfg.measurementId.trim()) && !cfg.useMocks;

type GtagFn = {
  (...args: unknown[]): void;
};

type GaWindow = Window & { dataLayer?: unknown[]; gtag?: GtagFn };

/**
 * The address Analytics may see: origin, path and non-secret query. The fragment is dropped
 * (claim links carry the token there) and secret query keys are removed.
 */
export function analyticsPageLocation(href: string): string {
  const url = new URL(href);
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (SECRET_QUERY.has(key.toLowerCase())) url.searchParams.delete(key);
  }
  return url.toString();
}

function gtagOf(win: GaWindow): GtagFn {
  win.dataLayer = win.dataLayer ?? [];
  if (!win.gtag) {
    // gtag.js reads the Arguments object, not a rest array.
    win.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params -- gtag.js requires the Arguments object
      win.dataLayer!.push(arguments);
    };
  }
  return win.gtag;
}

/**
 * Loads gtag.js once and returns a `pageView` sender. Returns null when Analytics is off.
 * Automatic page views are disabled so the SPA can send a sanitized `page_view` itself.
 */
export function startGa4(
  cfg: { measurementId: string; useMocks: boolean },
  win: GaWindow = window,
  doc: Document = document,
): { pageView(href: string, title: string): void } | null {
  if (!ga4Active(cfg)) return null;
  const id = cfg.measurementId.trim();
  const gtag = gtagOf(win);
  if (!doc.getElementById(GA4_SCRIPT_ID)) {
    gtag("js", new Date());
    gtag("config", id, { send_page_view: false });
    const s = doc.createElement("script");
    s.id = GA4_SCRIPT_ID;
    s.async = true;
    s.src = `${GA4_SCRIPT_ORIGIN}/gtag/js?id=${encodeURIComponent(id)}`;
    doc.head.appendChild(s);
  }
  return {
    pageView(href, title) {
      const page_location = analyticsPageLocation(href);
      gtag("event", "page_view", {
        page_location,
        page_title: title,
        page_path: new URL(page_location).pathname,
      });
    },
  };
}
