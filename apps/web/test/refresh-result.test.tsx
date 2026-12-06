// SPDX-License-Identifier: AGPL-3.0-only
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { App } from "../src/app/App.tsx";
import { createMockServices } from "../src/app/services.tsx";
import { demoSession } from "../src/mocks/auth.ts";

describe("refresh result", () => {
  it("says the in-flight list is up to date when a refresh changes nothing", async () => {
    render(
      <MemoryRouter initialEntries={["/w/riverbend/payments/in-flight"]}>
        <App services={createMockServices({ session: demoSession() })} />
      </MemoryRouter>,
    );
    const refresh = await screen.findByRole("button", { name: "Refresh" });
    await userEvent.click(refresh);
    expect(await screen.findByText("Up to date")).toBeInTheDocument();
    expect(refresh).not.toHaveAttribute("aria-busy", "true");
  });
});
