// SPDX-License-Identifier: AGPL-3.0-only
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { describe, expect, it } from "vitest";
import { App } from "../src/app/App.tsx";
import { createMockServices } from "../src/app/services.tsx";
import { demoSession } from "../src/mocks/auth.ts";
import { pickUpNext, type UpNextApplication, type UpNextOffer, type UpNextReport } from "../src/lib/upNext.ts";
import { demoNow } from "../src/mocks/clock.ts";

function Where() {
  const l = useLocation();
  return <output data-testid="where">{l.pathname + l.search}</output>;
}

const app = (over: Partial<UpNextApplication> = {}): UpNextApplication => ({
  id: "app_1",
  title: "Draft",
  status: "draft",
  closes: "2027-06-01T00:00:00Z",
  problems: [{ field: "/need", message: "is required", type: "required", section: "Project" }],
  ...over,
});
const report = (over: Partial<UpNextReport> = {}): UpNextReport => ({ id: "req_1", title: "Final report", awardTitle: "Pilot", status: "scheduled", dueAt: "2027-06-30T00:00:00Z", ...over });
const offer = (over: Partial<UpNextOffer> = {}): UpNextOffer => ({ id: "awd_1", title: "An award", kind: "accept", ...over });

describe("up next", () => {
  it("ranks an overdue report ahead of a closing draft, an offer, a due report, and a later draft", () => {
    const now = demoNow();
    const picked = (reports: UpNextReport[], applications: UpNextApplication[], offers: UpNextOffer[] = []) => pickUpNext({ now, reports, applications, offers }, "/w/alder-creek")?.kind;
    expect(picked([report({ status: "overdue", dueAt: "2027-04-01T00:00:00Z" })], [app({ closes: "2027-04-25T00:00:00Z" })], [offer()])).toBe("overdue-report");
    expect(picked([report({ status: "due" })], [app({ closes: "2027-04-25T00:00:00Z" })], [offer()])).toBe("closing");
    expect(picked([report({ status: "due" })], [app()], [offer()])).toBe("offer");
    expect(picked([report({ status: "due" })], [app()])).toBe("report-due");
    expect(picked([], [app()])).toBe("draft");
    expect(picked([], [])).toBeUndefined();
  });

  it("leads Alder Creek with the Mobile Health draft, naming the overage and the missing attestation", async () => {
    render(
      <MemoryRouter initialEntries={["/w/alder-creek"]}>
        <App services={createMockServices({ session: demoSession() })} />
        <Where />
      </MemoryRouter>,
    );
    const card = await screen.findByRole("region", { name: "Up next" });
    expect(card).toHaveTextContent("Mobile Health Navigation for Rural Families");
    expect(card).toHaveTextContent("Budget total $153,000 exceeds the requested amount $150,000");
    expect(card).toHaveTextContent("The attestation is missing");
    const fix = within(card).getByRole("link", { name: "Fix" });
    expect(fix.getAttribute("href")).toMatch(/\/edit\?section=/);
    fireEvent.click(fix);
    await waitFor(() => expect(screen.getByTestId("where").textContent).toMatch(/\/edit\?section=/));
    expect(await screen.findByRole("heading", { name: /Mobile Health/ })).toBeInTheDocument();
    const where = screen.getByTestId("where").textContent ?? "";
    const section = new URLSearchParams(where.split("?")[1] ?? "").get("section") ?? "";
    const anchor = `sec-${section.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    await waitFor(() => {
      const sectionEl = document.getElementById(anchor);
      expect(sectionEl?.querySelector("[role='alert'], [aria-invalid='true']")).not.toBeNull();
    });
  });
});
