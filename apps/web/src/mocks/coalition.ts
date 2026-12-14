// SPDX-License-Identifier: AGPL-3.0-only
// The Alder Creek coalition the demo person can open: a partner who has not confirmed, and a
// sponsored project whose sponsor they can approve on this screen.
import type { CoalitionApi, CoalitionView } from "../api/coalition.ts";

const HEALTH = "app_90000000-0000-7000-8000-000000000001";

export function createMockCoalitionApi(): CoalitionApi {
  let summary = "";
  let approved = false;
  return {
    coalition: async (applicationId): Promise<CoalitionView> => ({
      id: applicationId || HEALTH,
      collaborators: [{ id: "share-harbor", name: "Harbor Light", role: "editor" }],
      partners: [{ name: "Valley Youth", role: "partner", status: "pending", budgetShareMinor: null, verified: false }],
      sponsor: { projectName: "Valley clinic van", sponsorName: "Harbor Light", description: "A mobile clinic.", approved },
      lastEdit: summary ? { path: "/summary", editorName: "you" } : null,
    }),
    saveCoalitionSummary: async (_id, text) => {
      summary = text;
      return { saved: true };
    },
    approveCoalitionSponsor: async () => {
      approved = true;
      return { approved: true };
    },
  };
}
