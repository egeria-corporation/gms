// SPDX-License-Identifier: AGPL-3.0-only
// Display formatting shared by screens. Amounts travel as CommonGrants Money (decimal string) or
// integer minor units; dates as ISO strings. Everything is in the page's language (i18n/current.ts)
// unless a `locale` is passed, as the front Worker does for each request.
import { formatCurrency, formatDateIn, type DateStyle, type Locale } from "@gms/i18n";
import type { Money, OppFunding } from "../api/types.ts";
import { getLocale, translate } from "../i18n/current.ts";

/** The clock display helpers read. The app points it at the demo clock in mock mode. */
let displayClock = (): Date => new Date();
export function setDisplayClock(fn: () => Date): void {
  displayClock = fn;
}
export function displayNow(): Date {
  return displayClock();
}

export function formatMoney(m: Money | undefined | null, locale: Locale = getLocale()): string {
  if (!m) return "—";
  const n = Number(m.amount);
  if (!Number.isFinite(n)) return "—";
  return formatCurrency(locale, n, m.currency);
}

export function formatMinor(minor: number | null | undefined, currency = "USD", locale: Locale = getLocale()): string {
  if (minor === null || minor === undefined) return "—";
  return formatMoney({ amount: String(minor / 100), currency }, locale);
}

/** "$50,000 – $150,000", "Up to $10,000", "From $5,000" or "—". */
export function formatAwardRange(f: OppFunding | undefined | null, locale: Locale = getLocale()): string {
  const min = f?.minAwardAmount;
  const max = f?.maxAwardAmount;
  if (min && max) return translate("shared", "format.awardRange", { min: formatMoney(min, locale), max: formatMoney(max, locale) }, locale);
  if (max) return translate("shared", "format.upTo", { max: formatMoney(max, locale) }, locale);
  if (min) return translate("shared", "format.from", { min: formatMoney(min, locale) }, locale);
  return "—";
}

/** "3–5 awards", "About 4 awards", or null when the call says nothing about it. */
export function formatAwardCount(f: OppFunding | undefined | null, locale: Locale = getLocale()): string | null {
  if (f?.minAwardCount && f.maxAwardCount) return translate("shared", "format.awardCountRange", { min: f.minAwardCount, max: f.maxAwardCount }, locale);
  if (f?.estimatedAwardCount) return translate("shared", "format.awardCountAbout", { count: f.estimatedAwardCount }, locale);
  return null;
}

/** "Apr 30, 2027" / "30 de abril de 2027" from an ISO date or date-time; "—" when missing or unparseable. */
export function formatDate(iso: string | null | undefined): string {
  return formatDateAs(iso, "short");
}

/** A date in another style (`medium`: "April 30, 2027" / "30 de abril de 2027") or language. */
export function formatDateAs(iso: string | null | undefined, style: DateStyle, locale: Locale = getLocale()): string {
  if (!iso) return "—";
  return formatDateIn(locale, iso, style) ?? "—";
}

/** Calendar days (UTC) from `now` until the ISO date or date-time; 0 on the day itself, negative once past. */
export function daysUntil(iso: string | null | undefined, now: Date = displayNow()): number | null {
  if (!iso) return null;
  const t = Date.parse(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(t)) return null;
  const day = (ms: number) => Math.floor(ms / 86_400_000);
  return day(t) - day(now.getTime());
}

const OPEN_STATES = new Set(["scheduled", "due", "overdue"]);

/**
 * What an open requirement or payment should read as, from its due date and the clock.
 * A stored "overdue" beside a future date becomes scheduled. A past due date reads overdue.
 * Submitted, accepted, held, and settled stay as stored.
 */
export function openTiming(stored: string, dueAt: string | null | undefined, now: Date = displayNow()): string {
  if (!OPEN_STATES.has(stored)) return stored;
  const days = daysUntil(dueAt, now);
  if (days === null) return stored === "overdue" ? "scheduled" : stored;
  if (days < 0) return "overdue";
  if (stored === "overdue") return "scheduled";
  return stored;
}

/** Dollars typed by a person ("1,200,000" or "$1.2m" is not accepted; digits, commas, a decimal point) → minor units. */
export function parseDollars(text: string): number | null {
  const clean = text.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

/**
 * A CommonGrants money amount as a decimal string. `150k` and `1.2m` are accepted.
 * Call this when the field blurs, not on each keystroke, so a partial paste is left alone.
 * Returns null when the text is not an amount. An empty string is null; the field decides whether to clear.
 */
export function parseMoneyAmount(text: string): string | null {
  const clean = text.trim().replace(/[$,\s]/g, "").replace(/\.$/, "");
  const match = /^(-?\d+(?:\.\d+)?)([km])?$/i.exec(clean);
  if (!match?.[1]) return null;
  const zeros = match[2]?.toLowerCase() === "k" ? 3 : match[2]?.toLowerCase() === "m" ? 6 : 0;
  return shiftDecimal(match[1], zeros);
}

/** Move a decimal string's point `zeros` places to the right, without binary floating point. */
function shiftDecimal(num: string, zeros: number): string {
  const neg = num.startsWith("-");
  const raw = neg ? num.slice(1) : num;
  const [whole = "0", frac = ""] = raw.split(".");
  const digits = `${whole}${frac}${"0".repeat(zeros)}`;
  const point = whole.length + zeros;
  const head = digits.slice(0, point).replace(/^0+(?=\d)/, "") || "0";
  const tail = digits.slice(point).replace(/0+$/, "");
  const body = tail ? `${head}.${tail}` : head;
  return neg && body !== "0" ? `-${body}` : body;
}

/** The CommonGrants applicant types, in the order the eligibility editor lists them, with each label's message. */
const APPLICANT_TYPE_KEY = {
  individual: "applicantType.individual",
  organization: "applicantType.organization",
  government_state: "applicantType.government_state",
  government_county: "applicantType.government_county",
  government_municipal: "applicantType.government_municipal",
  government_special_district: "applicantType.government_special_district",
  government_tribal: "applicantType.government_tribal",
  organization_tribal_other: "applicantType.organization_tribal_other",
  school_district_independent: "applicantType.school_district_independent",
  higher_education_public: "applicantType.higher_education_public",
  higher_education_private: "applicantType.higher_education_private",
  non_profit_with_501c3: "applicantType.non_profit_with_501c3",
  nonprofit_without_501c3: "applicantType.nonprofit_without_501c3",
  for_profit_small_business: "applicantType.for_profit_small_business",
  for_profit_not_small_business: "applicantType.for_profit_not_small_business",
  unrestricted: "applicantType.unrestricted",
  custom: "applicantType.custom",
} as const;
export const APPLICANT_TYPE_CODES = Object.keys(APPLICANT_TYPE_KEY) as (keyof typeof APPLICANT_TYPE_KEY)[];
export type ApplicantTypeCode = keyof typeof APPLICANT_TYPE_KEY;
const isApplicantType = (code: string): code is ApplicantTypeCode => code in APPLICANT_TYPE_KEY;

/** Each code's label, read in the current language every time (shared catalog, `applicantType.*`). */
export const APPLICANT_TYPE_LABELS: Readonly<Record<string, string>> = Object.defineProperties(
  {},
  Object.fromEntries(APPLICANT_TYPE_CODES.map((code) => [code, { enumerable: true, get: () => translate("shared", APPLICANT_TYPE_KEY[code]) }])),
);
export const applicantTypeLabel = (code: string): string => applicantTypeLabelIn(code, getLocale());
export const applicantTypeLabelIn = (code: string, locale: Locale): string => (isApplicantType(code) ? translate("shared", APPLICANT_TYPE_KEY[code], undefined, locale) : code);

export const slugify = (title: string): string =>
  title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100)
    .replace(/-+$/, "") || "opportunity";
