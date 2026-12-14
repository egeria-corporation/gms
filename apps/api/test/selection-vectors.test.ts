// SPDX-License-Identifier: AGPL-3.0-only
// The Worker imports the same package the Node tests do. These are the golden vectors from
// docs/lotteries.md, asserted again here so a drift in either copy fails this suite.
import { draw, type DrawEntry } from "@gms/selection";
import { describe, expect, it } from "vitest";

const SECRET = "gms-lottery-v1";
const BEACON = "0102030405060708090a0b0c0d0e0f10";
const POOL: DrawEntry[] = [
  { id: "a", weight: 1, stratum: "east", amountMinor: 100 },
  { id: "b", weight: 1, stratum: "east", amountMinor: 100 },
  { id: "c", weight: 2, stratum: "west", amountMinor: 50 },
  { id: "d", weight: 1, amountMinor: 500 },
  { id: "e", weight: 1, stratum: "west", amountMinor: 40 },
];

describe("selection package, as the Worker imports it", () => {
  it("returns the published order for slots, budget, strata and weights", async () => {
    const full = await draw(POOL, { slots: 3, budgetMinor: 200, strata: [{ key: "east", slots: 1 }, { key: "west", slots: 1 }], alternates: 1 }, SECRET, BEACON);
    expect(full.ordered).toEqual(["d", "c", "b", "e", "a"]);
    expect(full.selected).toEqual(["b", "c", "e"]);
    expect(full.alternates).toEqual([{ id: "d", position: 1 }]);
    const slots = await draw(POOL, { slots: 2, alternates: 2 }, SECRET, BEACON);
    expect(slots.selected).toEqual(["d", "c"]);
    const budget = await draw(POOL, { budgetMinor: 150, alternates: 1 }, SECRET, BEACON);
    expect(budget.selected).toEqual(["c", "b"]);
    const heavy = await draw(
      [
        { id: "a", weight: 1, amountMinor: 10 },
        { id: "b", weight: 1, amountMinor: 10 },
        { id: "c", weight: 5, amountMinor: 10 },
        { id: "d", weight: 1, amountMinor: 10 },
      ],
      { slots: 2, alternates: 1 },
      SECRET,
      BEACON,
    );
    expect(heavy.ordered).toEqual(["c", "a", "b", "d"]);
    expect(heavy.selected).toEqual(["c", "a"]);
  });
});
