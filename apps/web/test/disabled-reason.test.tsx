// SPDX-License-Identifier: AGPL-3.0-only
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { App } from "../src/app/App.tsx";
import { createMockServices } from "../src/app/services.tsx";
import { demoSession } from "../src/mocks/auth.ts";

describe("disabled reasons", () => {
  it("keeps Continue enabled when the organization name is empty and focuses the field", async () => {
    render(
      <MemoryRouter initialEntries={["/onboarding/funder/organization"]}>
        <App services={createMockServices({ session: demoSession() })} />
      </MemoryRouter>,
    );
    const button = await screen.findByRole("button", { name: /Continue to Brand/ });
    expect(button).toBeEnabled();
    await userEvent.click(button);
    expect(screen.getByLabelText(/Organization name/)).toHaveFocus();
    expect(screen.getByText("Enter the organization name.")).toBeInTheDocument();
  });
});
