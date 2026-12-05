// SPDX-License-Identifier: AGPL-3.0-only
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { App } from "../src/app/App.tsx";
import { createMockServices } from "../src/app/services.tsx";
import { chartGroups } from "../src/screens/funder/AnalyticsExtras.tsx";
import { assertProductionConfig } from "../src/productionEnv.ts";
import { changeLocale } from "../src/i18n/current.ts";
import { demoSession } from "../src/mocks/auth.ts";

const KEY = /^[a-z]\w*\.[a-zA-Z]\w*$/;

function open(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App services={createMockServices({ session: demoSession() })} />
    </MemoryRouter>,
  );
}

describe("bulk send audiences", () => {
  it("names the audiences in English and Spanish, never as message keys", async () => {
    open("/w/riverbend/communications");
    const select = await screen.findByLabelText("Recipients");
    const labels = () => within(select).getAllByRole("option").map((option) => option.textContent ?? "");
    expect(labels()).toEqual(expect.arrayContaining(["Applicants · Submitted", "Grantees · award Active"]));
    expect(labels().filter((label) => KEY.test(label))).toEqual([]);

    await changeLocale("es");
    const spanish = await screen.findByLabelText("Destinatarios");
    const esLabels = within(spanish).getAllByRole("option").map((option) => option.textContent ?? "");
    expect(esLabels).toEqual(expect.arrayContaining(["Solicitantes · Enviada", "Beneficiarios · subvención Activa"]));
    expect(esLabels.filter((label) => KEY.test(label))).toEqual([]);
  });
});

describe("equity lens groups", () => {
  it("never names a group of 1 or 4, and drops a merged row that is still under 5", () => {
    const named = chartGroups(
      [
        { label: "One", value: 1 },
        { label: "Four", value: 4 },
        { label: "Five", value: 5 },
        { label: "Twelve", value: 12 },
      ],
      "Other (fewer than 5 each)",
    );
    expect(named.rows.map((row) => row.label)).toEqual(["Twelve", "Five", "Other (fewer than 5 each)"]);
    expect(named.omitted).toBe(0);
    expect(named.rows.map((row) => row.label).join(" ")).not.toMatch(/One|Four/);

    const omitted = chartGroups(
      [
        { label: "One", value: 1 },
        { label: "Three", value: 3 },
        { label: "Twelve", value: 12 },
      ],
      "Other (fewer than 5 each)",
    );
    expect(omitted.rows.map((row) => row.label)).toEqual(["Twelve"]);
    expect(omitted.omitted).toBe(4);
    expect(omitted.rows.map((row) => row.label).join(" ")).not.toMatch(/One|Three/);
  });
});

describe("production config", () => {
  it("refuses a production build that would fall back to demo data", () => {
    expect(() => assertProductionConfig("production", {})).toThrow(/VITE_API_BASE_URL and VITE_SUPABASE_URL/);
    expect(() => assertProductionConfig("production", { VITE_USE_MOCKS: "false", VITE_API_BASE_URL: "https://api.example" })).toThrow(/VITE_SUPABASE_URL/);
    expect(() => assertProductionConfig("production", { VITE_API_BASE_URL: "https://api.example", VITE_SUPABASE_URL: "https://db.example" })).not.toThrow();
    expect(() => assertProductionConfig("production", { VITE_USE_MOCKS: "true" })).not.toThrow();
    expect(() => assertProductionConfig("development", {})).not.toThrow();
  });
});

describe("demo ribbon", () => {
  it("shows on a public page and stays off the embed route", async () => {
    open("/");
    const note = await screen.findByRole("note", { name: "Demo data" });
    await userEvent.click(within(note).getByRole("button", { name: "About this data" }));
    expect(screen.getByText(/sample workspaces/)).toBeVisible();
  });

  it("is not rendered inside /embed", async () => {
    open("/embed/f/riverbend/o/community-health-2027");
    await screen.findByRole("main");
    expect(screen.queryByRole("note", { name: "Demo data" })).not.toBeInTheDocument();
  });
});
