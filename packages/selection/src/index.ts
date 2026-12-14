// SPDX-License-Identifier: AGPL-3.0-only
// A lottery anyone can re-run. The funder's secret is committed (SHA-256) before the pool exists.
// The seed is HMAC-SHA256(secret, beacon || pool hash). A counter stream of HMAC-SHA256 draws
// unbiased indexes by rejection sampling, Fisher-Yates shuffles one ticket per weight, and the
// unique order is then filled: strata, the open pool, slots or a budget (a request that does not
// fit is skipped), then alternates. No clock and no network: the same inputs always return the
// same order, in Node and in a Worker.

const enc = new TextEncoder();

/** League of Entropy chained mainnet: 30-second rounds since this Unix genesis. */
export const DRAND_GENESIS = 1_595_431_050;
export const DRAND_PERIOD_SECONDS = 30;
/** Chain hash of the drand mainnet (chained, 30s). The public beacon URL is `https://api.drand.sh/{chain}/public/{round}`. */
export const DRAND_CHAIN = "8990e7a9aaed2ffed73dbd7092123d6f289930540d7651336225dc172e51b2ce";

export interface DrawEntry {
  id: string;
  /** Tickets in the shuffle, 1 to 5. Missing means 1. */
  weight?: number;
  /** Stratum key, when the rules name strata. Absent means the open pool only. */
  stratum?: string;
  /** Requested amount in minor units. Missing means 0, so a budget never skips it. */
  amountMinor?: number;
}

export interface StratumRule {
  key: string;
  /** How many of this stratum are taken before the open pool. */
  slots: number;
}

export interface DrawRules {
  /** Stop after this many selected. Omit to let the budget decide. */
  slots?: number;
  /** Stop taking a request that does not fit what remains, and keep going. */
  budgetMinor?: number;
  strata?: StratumRule[];
  /** How many of the remainder are alternates, in shuffle order. */
  alternates?: number;
}

export interface DrawOutcome {
  commit: string;
  poolHash: string;
  seed: string;
  /** Unique ids in shuffle order. Selection walks this list. */
  ordered: string[];
  selected: string[];
  alternates: { id: string; position: number }[];
  rest: string[];
}

export function hex(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += b.toString(16).padStart(2, "0");
  return s;
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return hex(new Uint8Array(buf));
}

async function hmac(key: string, message: BufferSource): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, message));
}

/** The public commit, published when the rules lock. `SHA-256(secret)` hex. */
export function commitOf(secret: string): Promise<string> {
  return sha256Hex(secret);
}

/** SHA-256 of the pool ids, sorted, one per line. */
export function poolHashOf(ids: readonly string[]): Promise<string> {
  return sha256Hex([...ids].sort().join("\n"));
}

/**
 * The round of drand mainnet that is due at `unixSeconds`.
 * Round 1 is the genesis time.
 */
export function beaconRoundAt(unixSeconds: number): number {
  return Math.floor((unixSeconds - DRAND_GENESIS) / DRAND_PERIOD_SECONDS) + 1;
}

/** The round due 24 hours after a stage closes. */
export function beaconRoundAfterClose(closeIso: string): number {
  const ms = Date.parse(closeIso);
  if (Number.isNaN(ms)) throw new Error("close time is not a date");
  return beaconRoundAt(Math.floor(ms / 1000) + 24 * 60 * 60);
}

function weightOf(w: number | undefined): number {
  const n = Math.round(w ?? 1);
  if (n < 1) return 1;
  if (n > 5) return 5;
  return n;
}

/** Unbiased integer in `[0, n)`. Rejects values that would bias the modulo. */
async function uniformBelow(next: () => Promise<number>, n: number): Promise<number> {
  if (n <= 1) return 0;
  const limit = Math.floor(0x1_0000_0000 / n) * n;
  for (;;) {
    const x = await next();
    if (x < limit) return x % n;
  }
}

async function fisherYates(items: string[], seed: string): Promise<string[]> {
  const key = await crypto.subtle.importKey("raw", enc.encode(seed), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  let counter = 0;
  const next = async (): Promise<number> => {
    const msg = new Uint8Array(4);
    new DataView(msg.buffer).setUint32(0, counter, false);
    counter += 1;
    const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, msg));
    return new DataView(sig.buffer, sig.byteOffset, 4).getUint32(0, false);
  };
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = await uniformBelow(next, i + 1);
    const atI = out[i];
    const atJ = out[j];
    if (atI === undefined || atJ === undefined) throw new Error("shuffle index");
    out[i] = atJ;
    out[j] = atI;
  }
  return out;
}

function uniqueInOrder(tickets: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of tickets) {
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

/**
 * Shuffle, then fill. Strata take first, up to each stratum's slots, in shuffle order.
 * The open pool is everyone not yet selected, still in shuffle order. A budget skips a
 * request that does not fit and continues. Alternates are the next ids after the cut.
 */
export async function draw(entries: readonly DrawEntry[], rules: DrawRules, secret: string, beacon: string): Promise<DrawOutcome> {
  if (rules.slots === undefined && rules.budgetMinor === undefined) throw new Error("a draw needs slots or a budget");
  const byId = new Map<string, DrawEntry>();
  for (const e of entries) byId.set(e.id, e);
  const ids = [...byId.keys()];
  const poolHash = await poolHashOf(ids);
  const commit = await commitOf(secret);
  const seed = hex(await hmac(secret, enc.encode(`${beacon}\n${poolHash}`)));
  const tickets: string[] = [];
  for (const id of [...ids].sort()) {
    const entry = byId.get(id);
    const n = weightOf(entry?.weight);
    for (let i = 0; i < n; i++) tickets.push(id);
  }
  const ordered = uniqueInOrder(await fisherYates(tickets, seed));
  const selected: string[] = [];
  let remaining = rules.budgetMinor ?? Number.POSITIVE_INFINITY;
  const cap = rules.slots ?? Number.POSITIVE_INFINITY;
  const take = (id: string): boolean => {
    if (selected.length >= cap || selected.includes(id)) return false;
    const amount = byId.get(id)?.amountMinor ?? 0;
    if (amount > remaining) return false;
    selected.push(id);
    remaining -= amount;
    return true;
  };
  for (const stratum of rules.strata ?? []) {
    let got = 0;
    for (const id of ordered) {
      if (got >= stratum.slots) break;
      if (byId.get(id)?.stratum !== stratum.key) continue;
      if (take(id)) got += 1;
    }
  }
  for (const id of ordered) take(id);
  const leftover = ordered.filter((id) => !selected.includes(id));
  const alternateCount = Math.max(0, rules.alternates ?? 0);
  const alternates = leftover.slice(0, alternateCount).map((id, i) => ({ id, position: i + 1 }));
  const rest = leftover.slice(alternateCount);
  return { commit, poolHash, seed, ordered, selected, alternates, rest };
}
