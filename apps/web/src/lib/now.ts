// SPDX-License-Identifier: AGPL-3.0-only
// The clock the screens use. Mock mode is frozen at the demo instant; a configured server uses
// the machine clock. Do not use this to mint ids, debounce announcements, or parse a date a
// person typed.
import { env } from "../env.ts";
import { demoNow } from "../mocks/clock.ts";

export function appNow(): Date {
  return env.useMocks ? demoNow() : new Date();
}
