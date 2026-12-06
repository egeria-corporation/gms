// SPDX-License-Identifier: AGPL-3.0-only
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import type { RankingRow } from "../src/api/funder.ts";
import { App } from "../src/app/App.tsx";
import { createMockServices } from "../src/app/services.tsx";
import { demoSession } from "../src/mocks/auth.ts";
import { MOCK_IDS } from "../src/mocks/funder.ts";
import { IDS } from "../src/mocks/store.ts";
import { panelOrder } from "../src/screens/funder/Panel.tsx";

const row = (over: Partial<RankingRow>): RankingRow => ({
  applicationId: "a",
  title: "T",
  applicant: "Org",
  status: "under_review",
  rank: 1,
  n: 2,
  mean: 80,
  median: 80,
  stdev: 1,
  spreadFlag: false,
  overalls: [],
  incomplete: [],
  requestedAmountMinor: 100,
  currency: "USD",
  assigned: 2,
  pending: 0,
  decision: null,
  ...over,
});

describe("panel order", () => {
  it("puts finished rows ahead of provisional ones, each by mean", () => {
    const names = panelOrder([
      row({ applicationId: "provisional-high", applicant: "High provisional", mean: 95, pending: 1 }),
      row({ applicationId: "finished-low", applicant: "Low finished", mean: 60, pending: 0 }),
      row({ applicationId: "finished-high", applicant: "High finished", mean: 90, pending: 0 }),
      row({ applicationId: "provisional-low", applicant: "Low provisional", mean: 40, pending: 2 }),
    ]).map((r) => r.applicant);
    expect(names).toEqual(["High finished", "Low finished", "High provisional", "Low provisional"]);
  });

  it("tags Harbor Light provisional, leaves spread blank until two reviews, and shows the committed $150,000", async () => {
    const services = createMockServices({ session: demoSession() });
    const harbor = (await services.api.getRanking(IDS.compHealth27, "full")).items.find((r) => r.applicationId === MOCK_IDS.harbor)!;
    expect(harbor.n).toBe(1);
    expect(harbor.pending).toBe(2);
    render(
      <MemoryRouter initialEntries={[`/w/riverbend/competitions/${IDS.compHealth27}/panel`]}>
        <App services={services} />
      </MemoryRouter>,
    );
    const table = await screen.findByRole("table", { name: "Ranking and decisions" });
    const harborRow = within(table).getByRole("row", { name: /Harbor Light Shelter/ });
    expect(within(harborRow).getByText("Provisional")).toBeInTheDocument();
    expect(within(harborRow).getByTitle("Spread needs at least two submitted reviews")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Decision summary" }).textContent).toContain("1 · $150,000");
  });
});
