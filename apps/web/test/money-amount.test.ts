// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { parseMoneyAmount } from "../src/lib/format.ts";

describe("parseMoneyAmount", () => {
  it("keeps a decimal string for the four spellings of one hundred fifty thousand", () => {
    expect(parseMoneyAmount("150k")).toBe("150000");
    expect(parseMoneyAmount("$150,000")).toBe("150000");
    expect(parseMoneyAmount("150,000")).toBe("150000");
    expect(parseMoneyAmount("150000")).toBe("150000");
  });

  it("scales millions on a decimal and leaves a partial paste unparsed", () => {
    expect(parseMoneyAmount("1.2m")).toBe("1200000");
    expect(parseMoneyAmount("150")).toBe("150");
    expect(parseMoneyAmount("$")).toBeNull();
    expect(parseMoneyAmount("150k extra")).toBeNull();
  });
});
