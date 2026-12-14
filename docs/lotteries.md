# Lotteries

A stage is decided by review, by lottery, by review then lottery, or by lottery then review. A stage with no selection is review, which is how every stage worked before this. There is no first-come-first-served and no vote.

The rules (`slots` or `budgetMinor`, optional `strata`, `weights` from 1 to 5, `alternates`, `beaconRound`) lock when the stage opens. A later edit returns 409 `selection_rules_locked`. The secret is 32 random bytes, encrypted with the same AES-GCM helper as other tenant secrets. `commit = SHA-256(secret)` is public from the moment the rules lock.

The beacon is the League of Entropy chained mainnet (30-second rounds, genesis `1595431050`, chain `8990e7a9aaed2ffed73dbd7092123d6f289930540d7651336225dc172e51b2ce`). At lock, the round is the one due 24 hours after the stage closes. A job fetches `https://api.drand.sh/{chain}/public/{round}`. If the round is not published yet, the draw waits and the screen says so.

`runDraw` is a person: an agent is refused even with `approvals:bypass`. It is idempotent per stage. One transaction writes the draw, then the existing decision proposals write drafts: selected applications are `approve` (the requested amount, or a fixed amount on the rules), alternates are `waitlist` with their position, and the rest are `decline`. No new outcome values. No redraw. `correctDraw` drops an ineligible selected entry, records the reason, and promotes the next alternate.

The pool is eligible, submitted, and not withdrawn, one per organization (Passport `orgId`, then EIN, otherwise the workspace). The earliest submission is kept. Near-duplicates (the same normalized name of at least 3 characters, or the same website host) must be confirmed. An application whose eligibility is unknown keeps Run draw off.

The public page is `/f/{handle}/o/{slug}/draw`, and `GET /gms/public/funders/{handle}/opportunities/{slug}/draw` is the same payload. Organization names are not on it. Check this draw re-runs this package in the browser. A signed-in applicant sees their own position. `announceAt` holds the public result until that time. Committing the draft decisions, and the letters, stays a person's action.

Letters `drawn`, `alternate` and `not_drawn` are in the shared template library. A short lottery application is inserted by migration `0051` for databases that already applied the gallery. It is not one of the nine starters frozen in `0036`.

## The order

1. `poolHash` is SHA-256 of the ids, sorted, one per line.
2. `seed` is hex of HMAC-SHA256(secret, `beacon + "\n" + poolHash`).
3. A counter stream of HMAC-SHA256(seed, uint32 big-endian counter) takes the first 4 bytes as an integer.
4. Rejection sampling: `limit = floor(2^32 / n) * n`. A draw at or above `limit` is discarded. Otherwise the index is `x % n`.
5. Fisher-Yates shuffles a ticket list. Entries are sorted by id. Each id is repeated `weight` times, clamped from 1 to 5. The unique order keeps the first time an id appears.
6. Strata are filled first, in the order the rules name them, walking the shuffle. Those count toward the slots.
7. The open pool follows, in shuffle order.
8. Slots stop at the count. A budget skips a request that does not fit what remains, and continues. A missing amount is 0.
9. Alternates are the next ids in the leftover order. They are not limited by the budget. The rest follows.

## Golden vectors

Secret `gms-lottery-v1`. Beacon `0102030405060708090a0b0c0d0e0f10`.

Pool:

| id | stratum | weight | amount |
|---|---|---|---|
| a | east | 1 | 100 |
| b | east | 1 | 100 |
| c | west | 2 | 50 |
| d |  | 1 | 500 |
| e | west | 1 | 40 |

Commit `dc5537816d99eef684d2b8d69115f688941037e39f14511e572bc0a50b265ccf`.

Pool hash `dbbc47f2a90b02153a78630eb0341612800f530bd3ae6dda5504e60ffbc64018`.

| Rules | Ordered | Selected | Alternates | Rest |
|---|---|---|---|---|
| slots 3, budget 200, east 1, west 1, alternates 1 | d, c, b, e, a | b, c, e | d | a |
| slots 2, alternates 2 | d, c, b, e, a | d, c | b, e | a |
| budget 150, alternates 1 | d, c, b, e, a | c, b | d | e, a |

Weights, four ids `a b c d` at amount 10, slots 2, alternates 1. Unweighted order `b, a, c, d`, selected `b, a`. With `c` at weight 5, order `c, a, b, d`, selected `c, a`, alternate `b`, rest `d`.

`beaconRoundAfterClose("2027-04-30T00:00:00Z")` is `7123286`.

The same vectors run in `packages/selection/test/draw.test.ts` and again from `apps/api/test/selection-vectors.test.ts`, which imports `@gms/selection` the way the Worker does.
