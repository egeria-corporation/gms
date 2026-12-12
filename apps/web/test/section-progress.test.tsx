// SPDX-License-Identifier: AGPL-3.0-only
import { render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { App } from "../src/app/App.tsx";
import { createMockServices } from "../src/app/services.tsx";
import { demoSession } from "../src/mocks/auth.ts";
import { APPLICANT_IDS, createMockApplicantApi } from "../src/mocks/applicant.ts";
import { progressOf } from "../src/lib/sectionProgress.ts";
import { nextDeadline } from "../src/screens/applicant/outside/shared.tsx";
import { sectionProgress } from "../src/screens/applicant/editorSync.ts";
import { LOI_FORM } from "../src/mocks/forms.ts";

describe("section progress", () => {
  it("counts required sections and leaves out a locked earlier stage", () => {
    const open = { lockedAt: null, response: { legalName: "Alder Creek" }, validationErrors: [{ field: "/legalName", message: "is required", type: "required" }], definition: LOI_FORM };
    const locked = { ...open, lockedAt: "2027-02-21T18:00:00Z", validationErrors: [] };
    expect(sectionProgress([locked, open]).total).toBe(sectionProgress([open]).total);
    expect(sectionProgress([open]).total).toBeGreaterThan(0);
    expect(sectionProgress([open]).done).toBeLessThan(sectionProgress([open]).total);
  });

  it("shows the same count on the dashboard and in the editor, and the full-proposal close on Find funding", async () => {
    const count = await progressOf(createMockApplicantApi({ session: async () => demoSession() }), `app_${APPLICANT_IDS.appHealth}`);
    const label = `${count.done} of ${count.total}`;
    const dashboard = render(
      <MemoryRouter initialEntries={["/w/alder-creek"]}>
        <App services={createMockServices({ session: demoSession() })} />
      </MemoryRouter>,
    );
    const upNext = await screen.findByRole("region", { name: "Up next" });
    expect(upNext).toHaveTextContent("Mobile Health Navigation for Rural Families");
    expect(upNext).toHaveTextContent(label);
    expect(within(upNext).getByRole("link", { name: "Fix" })).toHaveAttribute("href", expect.stringContaining("/edit"));
    dashboard.unmount();
    const editor = render(
      <MemoryRouter initialEntries={[`/w/alder-creek/applications/app_${APPLICANT_IDS.appHealth}/edit`]}>
        <App services={createMockServices({ session: demoSession() })} />
      </MemoryRouter>,
    );
    expect(await screen.findByText(label)).toBeInTheDocument();
    editor.unmount();
    render(
      <MemoryRouter initialEntries={["/w/alder-creek/find"]}>
        <App services={createMockServices({ session: demoSession() })} />
      </MemoryRouter>,
    );
    const health = await screen.findByRole("article", { name: "Community Health Grants 2027" });
    expect(health).toHaveTextContent("Full proposal");
    expect(health).toHaveTextContent("Apr 30, 2027");
    expect(health).not.toHaveTextContent("Feb 28, 2027");
    await waitFor(() => expect(health).toHaveTextContent(label));
  });

  it("drops the letter-of-inquiry date once the application is a full proposal", () => {
    const dates = { loiDue: "2027-04-25", fullDue: "2027-06-01", internalDue: null, rolling: false };
    expect(nextDeadline(dates, new Date("2027-04-20T16:00:00Z"), "loi")?.key).toBe("loiDue");
    expect(nextDeadline(dates, new Date("2027-04-20T16:00:00Z"), "drafting")?.key).toBe("fullDue");
  });
});
