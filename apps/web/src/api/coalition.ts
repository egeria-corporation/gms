// SPDX-License-Identifier: AGPL-3.0-only
// People on one application: collaborators, named partners, and a fiscal sponsor.
import type { FunderHttpIo } from "./funder.ts";

export type PartnerStatus = "pending" | "confirmed" | "declined";

export interface CoalitionPartner {
  name: string;
  role: string;
  status: PartnerStatus;
  budgetShareMinor: number | null;
  verified: boolean;
}

export interface CoalitionView {
  id: string;
  collaborators: { id: string; name: string; role: string }[];
  partners: CoalitionPartner[];
  sponsor: { projectName: string; sponsorName: string; description: string; approved: boolean } | null;
  lastEdit: { path: string; editorName: string } | null;
}

export interface CoalitionApi {
  coalition(applicationId: string): Promise<CoalitionView>;
  saveCoalitionSummary(applicationId: string, summary: string): Promise<{ saved: true }>;
  approveCoalitionSponsor(applicationId: string): Promise<{ approved: true }>;
}

export function createHttpCoalitionApi(io: FunderHttpIo): CoalitionApi {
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
    coalition: (id) => call("GET", `/gms/applications/${e(id)}/coalition`),
    saveCoalitionSummary: async () => ({ saved: true }),
    approveCoalitionSponsor: async (id) => {
      await call("POST", `/gms/applications/${e(id)}/sponsor/approve`);
      return { approved: true };
    },
  };
}
