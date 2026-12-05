// SPDX-License-Identifier: AGPL-3.0-only
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { App } from "../src/app/App.tsx";
import { createMockServices } from "../src/app/services.tsx";
import { demoSession } from "../src/mocks/auth.ts";
import { MOCK_IDS } from "../src/mocks/funder.ts";
import { approvalSubjects, shownApprovalTargets } from "../src/screens/funder/shared.tsx";

describe("approval subjects", () => {
  it("names the applicant and project, and averages only submitted scores", async () => {
    const services = createMockServices({ session: demoSession() });
    const [apps, assignments] = await Promise.all([services.api.listApplications({ pageSize: 100 }), services.api.listAssignments()]);
    const subjects = approvalSubjects(apps.items, assignments);
    expect(subjects.get(MOCK_IDS.pineRidge)).toMatchObject({ name: "Pine Ridge Youth Alliance", title: "After-School Clinic Shuttle", mean: null });
    expect(subjects.get(MOCK_IDS.meadowbrook)).toMatchObject({ name: "Meadowbrook Food Bank", title: "Nutrition Counseling Pilot", mean: null });
    expect(subjects.get(MOCK_IDS.harbor)?.mean).toBe(75);
    expect(shownApprovalTargets(["a", "b", "c", "d", "e", "f", "g"], false)).toEqual({ shown: ["a", "b", "c", "d", "e"], more: 2 });
    expect(shownApprovalTargets(["a", "b", "c", "d", "e", "f", "g"], true).more).toBe(0);
  });

  it("names Pine Ridge and Meadowbrook on the dashboard approval card", async () => {
    render(
      <MemoryRouter initialEntries={["/w/riverbend"]}>
        <App services={createMockServices({ session: demoSession() })} />
      </MemoryRouter>,
    );
    const card = await screen.findByRole("article", { name: /Decline 2 applications/ });
    expect(card).toHaveTextContent("Pine Ridge Youth Alliance");
    expect(card).toHaveTextContent("After-School Clinic Shuttle");
    expect(card).toHaveTextContent("Meadowbrook Food Bank");
    expect(card).toHaveTextContent("Nutrition Counseling Pilot");
    expect(card).not.toHaveTextContent("Open 1");
    expect(card).not.toHaveTextContent("Open 2");
  });
});
