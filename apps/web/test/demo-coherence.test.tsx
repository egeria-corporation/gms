// SPDX-License-Identifier: AGPL-3.0-only
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { App } from "../src/app/App.tsx";
import { createMockServices } from "../src/app/services.tsx";
import { openTiming } from "../src/lib/format.ts";
import { demoSession } from "../src/mocks/auth.ts";
import { DEMO_INSTANT } from "../src/mocks/clock.ts";
import { demoApplicationCounts } from "../src/mocks/demoSeed.ts";
import { seedApplicantStore } from "../src/mocks/applicant.ts";
import { seedStore } from "../src/mocks/store.ts";
import { timeAgo } from "../src/screens/funder/shared.tsx";

const clock = new Date(DEMO_INSTANT);

function open(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App services={createMockServices({ session: demoSession() })} />
    </MemoryRouter>,
  );
}

describe("the demo clock", () => {
  it("does not call a future timestamp just now, and derives overdue from the date", () => {
    expect(timeAgo("2027-06-01T00:00:00Z", clock)).not.toBe("just now");
    expect(timeAgo("2027-06-01T00:00:00Z", clock)).toMatch(/2027/);
    expect(openTiming("overdue", "2027-04-14T00:00:00Z", clock)).toBe("overdue");
    expect(openTiming("overdue", "2027-06-30T00:00:00Z", clock)).toBe("scheduled");
    expect(openTiming("due", "2027-04-01T00:00:00Z", clock)).toBe("overdue");
    expect(openTiming("accepted", "2027-01-01T00:00:00Z", clock)).toBe("accepted");
  });

  it("shows April 20, 2027 on the funder dashboard", async () => {
    open("/w/riverbend");
    expect(await screen.findByText(/Apr 20, 2027/)).toBeInTheDocument();
  });
});

describe("one set of demo records", () => {
  it("counts analytics from the same applications the inbox lists", async () => {
    const api = createMockServices({ session: demoSession() }).api;
    const listed = await api.listApplications({ pageSize: 100 });
    const fromRows: Record<string, number> = {};
    for (const row of listed.items) fromRows[row.status] = (fromRows[row.status] ?? 0) + 1;
    expect(fromRows).toEqual(demoApplicationCounts());
    expect((await api.portfolio()).applications).toEqual(fromRows);
    expect((await api.cycleReport(listed.items[0]!.competitionId)).submitted).toBe(fromRows.submitted);
  });

  it("uses one Housing Stability amount range", () => {
    const published = seedStore().workspaces.find((w) => w.record.handle === "riverbend")!.opportunities.find((o) => o.slug === "housing-stability-2027")!;
    const discovered = seedApplicantStore().competitions.find((c) => c.slug === "housing-stability-2027")!;
    expect(discovered.funding.minAwardAmount).toEqual(published.funding.minAwardAmount);
    expect(discovered.funding.maxAwardAmount).toEqual(published.funding.maxAwardAmount);
  });
});

describe("the signed-in person", () => {
  it("is Dana Ortiz in the applicant workspace as well as the funder ones", async () => {
    open("/w/alder-creek");
    const rail = await screen.findByRole("navigation", { name: "Applicant workspace" });
    expect(rail.textContent).toContain("Dana Ortiz");
    expect(rail.textContent).toContain("Authorized representative");
    expect(rail.textContent).not.toContain("Maria Santos");
    expect(screen.getByRole("link", { name: "Account: Dana Ortiz" })).toBeInTheDocument();
  });
});

describe("payments through Passport switched off", () => {
  it("says a settled Passport payment was sent before the switch was turned off", async () => {
    open("/w/riverbend/payments/in-flight");
    expect(await screen.findByText("Sent through Passport before payments through Passport were switched off")).toBeInTheDocument();
    expect(screen.getByText("Payments through Passport are not switched on yet")).toBeInTheDocument();
  });
});
