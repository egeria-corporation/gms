// SPDX-License-Identifier: AGPL-3.0-only
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { App } from "../src/app/App.tsx";
import { createMockServices } from "../src/app/services.tsx";
import { demoSession } from "../src/mocks/auth.ts";

describe("report forms", () => {
  it("names the built-in progress report and copies it into the workspace", async () => {
    render(
      <MemoryRouter initialEntries={["/w/riverbend/reporting"]}>
        <App services={createMockServices({ session: demoSession() })} />
      </MemoryRouter>,
    );
    expect(await screen.findAllByText("Built-in progress report")).not.toHaveLength(0);
    expect((await screen.findByRole("button", { name: /Send reminder to / })).textContent).not.toMatch(/Send reminder to \d+$/);
    await userEvent.click(await screen.findByRole("button", { name: "Start from the built-in report form" }));
    expect(await screen.findByRole("heading", { name: /Progress report/ }, { timeout: 4000 })).toBeInTheDocument();
  });
});
