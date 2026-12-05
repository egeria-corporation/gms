// SPDX-License-Identifier: AGPL-3.0-only
import { Suspense } from "react";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { changeLocale } from "../src/i18n/current.ts";
import { useT } from "../src/i18n/index.tsx";

function Probe() {
  const t = useT("public");
  return <p>{t("signIn.signInToOpengrantsGms")}</p>;
}

describe("useT", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("loads a Spanish catalog that was not preloaded without a conditional use()", async () => {
    const errors: string[] = [];
    vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
      errors.push(args.map((a) => (a instanceof Error ? a.message : String(a))).join(" "));
    });
    render(
      <Suspense fallback={<p>loading</p>}>
        <Probe />
      </Suspense>,
    );
    expect(await screen.findByText("Sign In to OpenGrants GMS")).toBeInTheDocument();
    await changeLocale("es");
    expect(await screen.findByText("Inicie sesión en OpenGrants GMS")).toBeInTheDocument();
    const text = errors.join("\n");
    expect(text).not.toMatch(/467/);
    expect(text).not.toMatch(/use\(\)/);
  });
});
