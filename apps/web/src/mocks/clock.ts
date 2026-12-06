// SPDX-License-Identifier: AGPL-3.0-only
// The demo's clock. Mock mode reads this instant everywhere a screen asks "what time is it",
// so relative dates, overdue, and the dashboard date stay still. Importing this file pulls in
// nothing else, so the web bundle can use it.
export const DEMO_INSTANT = "2027-04-20T16:00:00.000Z";

export function demoNow(): Date {
  return new Date(DEMO_INSTANT);
}
