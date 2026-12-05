// SPDX-License-Identifier: AGPL-3.0-only
// Loads one application's current-stage forms and counts required sections. Callers that already
// hold the forms use `sectionProgress` directly.
import type { ApplicantApi } from "../api/applicant.ts";
import { sectionProgress } from "../screens/applicant/editorSync.ts";

export async function progressOf(api: ApplicantApi, id: string): Promise<{ done: number; total: number }> {
  const app = await api.application(id);
  const open = app.forms.filter((f) => !f.lockedAt);
  const forms = await Promise.all(
    open.map(async (f) => ({
      lockedAt: null,
      response: f.response,
      validationErrors: f.validationErrors,
      definition: await api.form(f.formId, f.version),
    })),
  );
  return sectionProgress(forms);
}
