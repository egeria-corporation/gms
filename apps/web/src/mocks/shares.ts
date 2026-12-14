// SPDX-License-Identifier: AGPL-3.0-only
// Fixture: Riverbend shares a competition and an application with Cascade County.
import type { SharesApi, ShareView } from "../api/shares.ts";

const competition: ShareView = {
  id: "share-river-health",
  direction: "by_us",
  objectType: "competition",
  objectId: "cmp-river-health",
  objectLabel: "River Health",
  otherName: "Cascade County Health Department",
  role: "reviewer",
  access: "open",
  asked: false,
  review: { assignmentId: "asg-river-health", criterion: "Fit" },
  expiresAt: null,
  revokedAt: null,
};

const application: ShareView = {
  id: "share-alder-clinic",
  direction: "by_us",
  objectType: "application",
  objectId: "app-alder-clinic",
  objectLabel: "Alder Creek clinic",
  otherName: "Cascade County Health Department",
  role: "viewer",
  access: "waiting",
  asked: false,
  review: null,
  expiresAt: null,
  revokedAt: null,
};

const incoming: ShareView = {
  id: "share-incoming",
  direction: "with_us",
  objectType: "docket",
  objectId: "cmp-cascade-docket",
  objectLabel: "County health docket",
  otherName: "Cascade County Health Department",
  role: "viewer",
  access: "open",
  asked: false,
  review: null,
  expiresAt: null,
  revokedAt: null,
};

export function createMockSharesApi(): SharesApi {
  const rows = [structuredClone(competition), structuredClone(application), structuredClone(incoming)];
  const one = (id: string) => {
    const row = rows.find((s) => s.id === id);
    if (!row) throw new Error("Share not found");
    return row;
  };
  return {
    async listShares() {
      return { shares: structuredClone(rows) };
    },
    async requestShareConsent(id) {
      const row = one(id);
      row.asked = true;
      return structuredClone(row);
    },
    async revokeShare(id) {
      const row = one(id);
      row.access = "revoked";
      row.revokedAt = new Date().toISOString();
      return structuredClone(row);
    },
    async leaveShare(id) {
      const row = one(id);
      row.access = "revoked";
      row.revokedAt = new Date().toISOString();
      return structuredClone(row);
    },
    async scoreSharedReview() {
      return { saved: true };
    },
  };
}
