// SPDX-License-Identifier: AGPL-3.0-only
// Sharing one record with another funder (docs/sharing.md). A share is not membership.
import type { FunderHttpIo } from "./funder.ts";

export type ShareAccess = "open" | "waiting" | "revoked" | "expired";
export type ShareDirection = "by_us" | "with_us";

export interface ShareView {
  id: string;
  direction: ShareDirection;
  objectType: string;
  objectId: string;
  objectLabel: string;
  otherName: string;
  role: string;
  access: ShareAccess;
  asked: boolean;
  review: { assignmentId: string; criterion: string } | null;
  expiresAt: string | null;
  revokedAt: string | null;
}

export interface SharesApi {
  listShares(): Promise<{ shares: ShareView[] }>;
  requestShareConsent(shareId: string): Promise<ShareView>;
  revokeShare(shareId: string): Promise<ShareView>;
  leaveShare(shareId: string): Promise<ShareView>;
  /** Saves the borrowed reviewer's score for the fixture's assignment. */
  scoreSharedReview(assignmentId: string, criterion: string, value: number): Promise<{ saved: true }>;
}

export function createHttpSharesApi(io: FunderHttpIo): SharesApi {
  const e = encodeURIComponent;
  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const token = await io.token();
    const ws = io.workspaceId();
    const res = await (io.fetch ?? fetch)(`${io.baseUrl}${path}`, {
      method,
      headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(ws ? { "X-GMS-Workspace": ws } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const j = (await res.json().catch(() => ({}))) as { data?: unknown; message?: string; errors?: unknown[] };
    if (!res.ok) throw io.fail(res.status, j.message ?? `Request failed (${res.status})`, j.errors ?? []);
    return j.data as T;
  }
  return {
    listShares: () => call("GET", "/gms/shares"),
    requestShareConsent: (id) => call("POST", `/gms/shares/${e(id)}/consent-request`),
    revokeShare: (id) => call("POST", `/gms/shares/${e(id)}/revoke`),
    leaveShare: (id) => call("POST", `/gms/shares/${e(id)}/leave`),
    scoreSharedReview: async (assignmentId, criterion, value) => {
      await call("PATCH", `/gms/review-assignments/${e(assignmentId)}`, { action: "submit", scores: { [criterion]: value } });
      return { saved: true };
    },
  };
}
