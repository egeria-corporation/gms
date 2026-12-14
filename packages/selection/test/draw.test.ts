// SPDX-License-Identifier: AGPL-3.0-only
// Golden vectors for docs/lotteries.md. The same inputs are asserted again from the API package,
// which is what the Worker imports, so Node and the Worker share one order.
import { describe, expect, it } from "vitest";
import { beaconRoundAfterClose, commitOf, draw, type DrawEntry, type DrawRules } from "../src/index.ts";

const SECRET = "gms-lottery-v1";
const BEACON = "0102030405060708090a0b0c0d0e0f10";

const POOL: DrawEntry[] = [
  { id: "a", weight: 1, stratum: "east", amountMinor: 100 },
  { id: "b", weight: 1, stratum: "east", amountMinor: 100 },
  { id: "c", weight: 2, stratum: "west", amountMinor: 50 },
  { id: "d", weight: 1, amountMinor: 500 },
  { id: "e", weight: 1, stratum: "west", amountMinor: 40 },
];

const FULL: DrawRules = { slots: 3, budgetMinor: 200, strata: [{ key: "east", slots: 1 }, { key: "west", slots: 1 }], alternates: 1 };

describe("draw", () => {
  it("commits the secret before any shuffle", async () => {
    expect(await commitOf(SECRET)).toBe("dc5537816d99eef684d2b8d69115f688941037e39f14511e572bc0a50b265ccf");
    const out = await draw(POOL, FULL, SECRET, BEACON);
    expect(out.commit).toBe("dc5537816d99eef684d2b8d69115f688941037e39f14511e572bc0a50b265ccf");
    expect(out.poolHash).toBe("dbbc47f2a90b02153a78630eb0341612800f530bd3ae6dda5504e60ffbc64018");
  });

  it("fills strata, skips a request the budget cannot hold, and names one alternate", async () => {
    const out = await draw(POOL, FULL, SECRET, BEACON);
    expect(out.ordered).toEqual(["d", "c", "b", "e", "a"]);
    expect(out.selected).toEqual(["b", "c", "e"]);
    expect(out.alternates).toEqual([{ id: "d", position: 1 }]);
    expect(out.rest).toEqual(["a"]);
  });

  it("takes the first slots and the next rows as alternates", async () => {
    const out = await draw(POOL, { slots: 2, alternates: 2 }, SECRET, BEACON);
    expect(out.selected).toEqual(["d", "c"]);
    expect(out.alternates.map((a) => a.id)).toEqual(["b", "e"]);
    expect(out.rest).toEqual(["a"]);
  });

  it("skips a request that does not fit the budget and continues", async () => {
    const out = await draw(POOL, { budgetMinor: 150, alternates: 1 }, SECRET, BEACON);
    expect(out.selected).toEqual(["c", "b"]);
    expect(out.alternates).toEqual([{ id: "d", position: 1 }]);
    expect(out.rest).toEqual(["e", "a"]);
  });

  it("gives a heavier ticket an earlier place", async () => {
    const plain: DrawEntry[] = [
      { id: "a", weight: 1, amountMinor: 10 },
      { id: "b", weight: 1, amountMinor: 10 },
      { id: "c", weight: 1, amountMinor: 10 },
      { id: "d", weight: 1, amountMinor: 10 },
    ];
    const heavy = plain.map((e) => (e.id === "c" ? { ...e, weight: 5 } : e));
    const unweighted = await draw(plain, { slots: 2, alternates: 1 }, SECRET, BEACON);
    const weighted = await draw(heavy, { slots: 2, alternates: 1 }, SECRET, BEACON);
    expect(unweighted.ordered).toEqual(["b", "a", "c", "d"]);
    expect(unweighted.selected).toEqual(["b", "a"]);
    expect(weighted.ordered).toEqual(["c", "a", "b", "d"]);
    expect(weighted.selected).toEqual(["c", "a"]);
    expect(weighted.alternates).toEqual([{ id: "b", position: 1 }]);
    expect(weighted.rest).toEqual(["d"]);
  });

  it("repeats the same order for the same inputs", async () => {
    const first = await draw(POOL, FULL, SECRET, BEACON);
    const second = await draw(POOL, FULL, SECRET, BEACON);
    expect(second).toEqual(first);
  });

  it("fixes the drand mainnet round 24 hours after close", () => {
    expect(beaconRoundAfterClose("2027-04-30T00:00:00Z")).toBe(7_123_286);
  });
});
