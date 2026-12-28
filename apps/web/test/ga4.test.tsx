// SPDX-License-Identifier: AGPL-3.0-only
// Google Analytics 4: off unless configured, the CSP, the first-party loader, sanitized page views,
// and the landing-page disclosure.
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { contentSecurityPolicy, GA4, headersFile } from "../build/headers.ts";
import { App } from "../src/app/App.tsx";
import { createMockServices } from "../src/app/services.tsx";
import { analyticsPageLocation, GA4_SCRIPT_ID, GA4_SCRIPT_ORIGIN, ga4Active, startGa4 } from "../src/lib/ga4.ts";
import { whoCanSeeAnswer } from "../src/lib/userback.ts";

const API = "https://gms.example";
const SB = "https://project.supabase.example";
const ID = "G-3PL114JXKN";

const directives = (csp: string) => Object.fromEntries(csp.split("; ").map((d) => [d.split(" ")[0]!, d.split(" ").slice(1)]));
const scripts = () => document.querySelectorAll(`script#${GA4_SCRIPT_ID}`);

afterEach(() => {
  scripts().forEach((s) => s.remove());
  delete (window as unknown as { dataLayer?: unknown; gtag?: unknown }).dataLayer;
  delete (window as unknown as { dataLayer?: unknown; gtag?: unknown }).gtag;
});

describe("Content-Security-Policy", () => {
  it("is unchanged and names no Analytics origin without a measurement id", () => {
    for (const id of [undefined, "", "  ", "UA-123", "GTM-XXXX"]) {
      expect(contentSecurityPolicy(API, SB, undefined, undefined, id)).toBe(contentSecurityPolicy(API, SB));
      expect(headersFile(API, SB, undefined, undefined, id)).not.toMatch(/googletagmanager|google-analytics|analytics\.google/);
    }
  });

  it("adds exactly the GA4 origins with a measurement id, and never inline scripts, eval, frames or Ads hosts", () => {
    const d = directives(contentSecurityPolicy(API, SB, undefined, undefined, ID));
    expect(d["script-src"]).toEqual(["'self'", ...GA4.script]);
    expect(d["connect-src"]).toEqual(["'self'", API, SB, "wss://project.supabase.example", ...GA4.connect]);
    expect(d["img-src"]).toEqual(["'self'", "data:", "https:"]);
    expect(d["style-src"]).toEqual(["'self'"]);
    expect(d["frame-src"]).toEqual(["'none'"]);
    expect(d["script-src"]).not.toContain("'unsafe-inline'");
    expect(d["script-src"]).not.toContain("'unsafe-eval'");
    expect(d["connect-src"]).toContain("https://stats.g.doubleclick.net");
    expect(contentSecurityPolicy(API, SB, undefined, undefined, ID)).not.toMatch(/googleadservices|googlesyndication|unsafe-inline|unsafe-eval/);
  });

  it("combines with the Google Picker and Userback", () => {
    const d = directives(contentSecurityPolicy(API, SB, { apiKey: "k", clientId: "c" }, "A-test", ID));
    expect(d["script-src"]).toEqual(["'self'", "https://apis.google.com", "https://accounts.google.com/gsi/client", "https://static.userback.io", "https://www.googletagmanager.com"]);
    expect(d["connect-src"]).toContain("https://www.google-analytics.com");
    expect(d["connect-src"]).toContain("https://*.analytics.google.com");
  });

  it("does not add Analytics origins to the apply widget", () => {
    expect(headersFile(API, SB, undefined, undefined, ID)).toMatch(/\/embed\/\*/);
    const embed = headersFile(API, SB, undefined, undefined, ID).split("/embed/*")[1]!;
    expect(embed).not.toMatch(/googletagmanager|google-analytics|analytics\.google/);
  });
});

describe("loader", () => {
  it("is off without a G- id and in mock mode", () => {
    expect(ga4Active({ measurementId: "", useMocks: false })).toBe(false);
    expect(ga4Active({ measurementId: ID, useMocks: true })).toBe(false);
    expect(ga4Active({ measurementId: "UA-1", useMocks: false })).toBe(false);
    expect(startGa4({ measurementId: "", useMocks: false })).toBeNull();
    expect(startGa4({ measurementId: ID, useMocks: true })).toBeNull();
    expect(scripts()).toHaveLength(0);
  });

  it("inserts gtag.js, disables the automatic page view, and sends a sanitized page_view", () => {
    const ga = startGa4({ measurementId: ` ${ID} `, useMocks: false })!;
    expect(scripts()).toHaveLength(1);
    const s = scripts()[0] as HTMLScriptElement;
    expect(s.src).toBe(`${GA4_SCRIPT_ORIGIN}/gtag/js?id=${ID}`);
    expect(s.async).toBe(true);
    const layer = (window as unknown as { dataLayer: IArguments[] }).dataLayer;
    expect(layer[0]![0]).toBe("js");
    expect(layer[1]![0]).toBe("config");
    expect(layer[1]![1]).toBe(ID);
    expect(layer[1]![2]).toEqual({ send_page_view: false });

    ga.pageView("https://gms.example/invitations/accept?token=secret-invite&lang=es#token=also-secret", "Accept invitation");
    const view = layer.at(-1)!;
    expect(view[0]).toBe("event");
    expect(view[1]).toBe("page_view");
    expect(view[2]).toEqual({
      page_location: "https://gms.example/invitations/accept?lang=es",
      page_title: "Accept invitation",
      page_path: "/invitations/accept",
    });
    expect(JSON.stringify(view[2])).not.toMatch(/secret/);
  });

  it("loads the tag once", () => {
    startGa4({ measurementId: ID, useMocks: false });
    startGa4({ measurementId: ID, useMocks: false });
    expect(scripts()).toHaveLength(1);
  });
});

describe("page location", () => {
  it("drops the fragment and secret query keys and keeps the rest", () => {
    expect(analyticsPageLocation("https://gms.example/awards/claim?token=abc&foo=1#token=xyz")).toBe("https://gms.example/awards/claim?foo=1");
    expect(analyticsPageLocation("https://gms.example/consent?req=jwt-here&next=/w")).toBe("https://gms.example/consent?next=%2Fw");
    expect(analyticsPageLocation("https://gms.example/signin?code=oauth&state=s")).toBe("https://gms.example/signin");
  });
});

describe("disclosure", () => {
  it("is added to the answer only when Analytics is active", () => {
    expect(whoCanSeeAnswer(false, false)).toBe("Only funders you apply to or accept an award from.");
    expect(whoCanSeeAnswer(false, true)).toMatch(/Google Analytics/);
    expect(whoCanSeeAnswer(true, true)).toMatch(/Userback/);
    expect(whoCanSeeAnswer(true, true)).toMatch(/Google Analytics/);
    expect(whoCanSeeAnswer(false, false)).not.toMatch(/Google Analytics/);
  });
});

describe("the app", () => {
  it("does not load Analytics in mock mode", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <App services={createMockServices({ session: null })} />
      </MemoryRouter>,
    );
    expect(scripts()).toHaveLength(0);
  });
});

describe("configured outside mock mode", () => {
  it("loads the tag from the app shell", async () => {
    vi.resetModules();
    vi.doMock("../src/env.ts", async (orig) => ({ env: { ...((await orig()) as { env: object }).env, ga4MeasurementId: ID, useMocks: false } }));
    await (await import("@gms/i18n")).loadCatalogs("en");
    const { App: ConfiguredApp } = await import("../src/app/App.tsx");
    const { createMockServices: services } = await import("../src/app/services.tsx");
    render(
      <MemoryRouter initialEntries={["/"]}>
        <ConfiguredApp services={services({ session: null })} />
      </MemoryRouter>,
    );
    expect(document.querySelector(`script#${GA4_SCRIPT_ID}`)).not.toBeNull();
    vi.doUnmock("../src/env.ts");
    vi.resetModules();
  });
});
