// SPDX-License-Identifier: AGPL-3.0-only
// The Userback feedback widget. Off unless VITE_USERBACK_TOKEN (Userback's public access token) is
// set at build time, and never in mock mode. The only person data sent is user id, name and email.
// Elements with the class `userback-block` are left out of screenshots and replays, and typing in
// elements with `userback-ignore` is not recorded (see the privacy markers on secrets, sign-in
// codes and payout facts).
import { translate } from "../i18n/current.ts";


export const USERBACK_SCRIPT = "https://static.userback.io/widget/v1.js";
export const USERBACK_SCRIPT_ID = "userback-widget";

/** The disclosure sentence, shown on the landing page only when the widget is active. */
export const USERBACK_DISCLOSURE =
  "If you use the Feedback button, your note and a screenshot of the page go to Userback, the tool we use to collect feedback; sign-in codes, security keys and bank details are left out of screenshots.";

export interface FeedbackUser {
  id: string;
  name: string;
  email: string;
}

interface UserbackApi {
  access_token: string;
  widget_settings?: { main_button_background_colour: string; main_button_text_colour: string };
  user_data?: { id: string; info: { name: string; email: string } };
  identify?: (id: string, info: { name: string; email: string }) => void;
  destroy?: () => void;
}
type UserbackWindow = { Userback?: UserbackApi };

/** The widget loads only with a token and outside mock mode. */
export const userbackActive = (cfg: { token: string; useMocks: boolean }): boolean => cfg.token.trim() !== "" && !cfg.useMocks;

/** The landing page answer, in the page's language, with a disclosure for each third party that is on. */
export function whoCanSeeAnswer(feedback: boolean, analytics = false): string {
  if (feedback && analytics) return translate("public", "landing.whoCanSee.withFeedbackAndAnalytics");
  if (feedback) return translate("public", "landing.whoCanSee.withFeedback");
  if (analytics) return translate("public", "landing.whoCanSee.withAnalytics");
  return translate("public", "landing.whoCanSee.plain");
}

const userData = (u: FeedbackUser) => ({ id: u.id, info: { name: u.name, email: u.email } });

/**
 * The Feedback button in the theme's colours: white on dark teal is 8.7:1. Userback's default, white
 * on light blue, is 2.54:1 and fails WCAG 1.4.3 on every page. Read from the theme tokens at load, so
 * the colours stay the design system's; without them (no stylesheet) Userback keeps its default.
 */
function widgetSettings(doc: Document): UserbackApi["widget_settings"] {
  const css = doc.defaultView?.getComputedStyle(doc.documentElement);
  const background = css?.getPropertyValue("--og-teal-dark").trim();
  const text = css?.getPropertyValue("--og-white").trim();
  return background && text ? { main_button_background_colour: background, main_button_text_colour: text } : undefined;
}

/**
 * Starts the widget once and keeps it in step with who is signed in. `sync(user)` is called with
 * the person (or null) whenever that is known or changes. Returns null when the widget is off.
 */
export function createUserback(
  cfg: { token: string; useMocks: boolean },
  win: Window & UserbackWindow = window,
  doc: Document = document,
): { sync(user: FeedbackUser | null): void } | null {
  if (!userbackActive(cfg)) return null;
  const token = cfg.token.trim();
  let started = false;
  let currentId: string | null = null;

  const load = (user: FeedbackUser | null) => {
    const settings = widgetSettings(doc);
    win.Userback = { access_token: token, ...(settings ? { widget_settings: settings } : {}), ...(user ? { user_data: userData(user) } : {}) };
    doc.getElementById(USERBACK_SCRIPT_ID)?.remove();
    const s = doc.createElement("script");
    s.id = USERBACK_SCRIPT_ID;
    s.src = USERBACK_SCRIPT;
    s.async = true;
    doc.head.appendChild(s);
  };

  return {
    sync(user) {
      const id = user?.id ?? null;
      if (!started) {
        started = true;
        currentId = id;
        load(user);
        return;
      }
      if (id === currentId) return;
      currentId = id;
      const ub = win.Userback;
      // Sign-in: `identify` (Userback's Business plan) updates the open widget in place.
      if (user && typeof ub?.identify === "function") {
        ub.identify(user.id, { name: user.name, email: user.email });
        ub.user_data = userData(user);
        return;
      }
      // Sign-out, or no `identify` on this plan: tear down and load again with the right person.
      ub?.destroy?.();
      load(user);
    },
  };
}
