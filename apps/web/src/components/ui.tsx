// SPDX-License-Identifier: AGPL-3.0-only
// Shared building blocks for live screens. Markup and class names come from the design canvas
// stylesheet (theme/app.css): .crumbs, .ph, .tabs, .tbl, .empty, .rc, .bnr.
import { Children, cloneElement, isValidElement, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Link } from "react-router";
import { ArrowDown, ArrowUp, CircleCheck, CircleDashed, CircleX, Info, RefreshCw, TriangleExclamationPoint, type LucideIcon } from "lucide-react";
import type { Checklist, FieldProblem } from "../api/types.ts";
import { ApiError } from "../api/client.ts";
import { actedRecently, announce } from "../lib/announce.ts";

import { translator } from "../i18n/index.tsx";
import { getLocale } from "../i18n/current.ts";

const tr = translator("shared");
export interface Crumb {
  label: string;
  to?: string;
}

/** The label for a control that is disabled because a save is in progress. */
export const savingLabel = (): string => tr("ui.saving");
/** Why a button is off when a required field is still empty. */
export const fillRequiredLabel = (): string => tr("ui.fillRequired");
/** Why a save stays off when the form still matches what is stored. */
export const nothingToSaveLabel = (): string => tr("ui.nothingToSave");

/** A short reason a control is unavailable, named by `aria-describedby` on that control. */
export function DisabledReason({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="small muted">
      {children}
    </p>
  );
}

export function PageHeader({ crumbs, title, badge, meta, actions }: { crumbs?: Crumb[]; title: string; badge?: ReactNode; meta?: ReactNode; actions?: ReactNode }) {
  return (
    <>
      {crumbs && crumbs.length > 0 && (
        <nav className="crumbs" aria-label={tr("ui.breadcrumb")}>
          {crumbs.map((c, i) => (
            <span key={`${c.label}-${i}`} className="row u-gap-6px">
              {i > 0 && <span aria-hidden="true">›</span>}
              {c.to ? <Link to={c.to}>{c.label}</Link> : <span aria-current={i === crumbs.length - 1 ? "page" : undefined}>{c.label}</span>}
            </span>
          ))}
        </nav>
      )}
      <div className="ph">
        <div>
          <div className="title">
            <h1>{title}</h1>
            {badge}
          </div>
          {meta && <div className="meta">{meta}</div>}
        </div>
        {actions && <div className="actions">{actions}</div>}
      </div>
    </>
  );
}

export interface TabItem<K extends string> {
  key: K;
  label: string;
  count?: number;
}

export function Tabs<K extends string>({ label, tabs, active, onChange, idPrefix, className }: { label: string; tabs: TabItem<K>[]; active: K; onChange: (key: K) => void; idPrefix: string; className?: string }) {
  return (
    <div className={className ? `tabs ${className}` : "tabs"} role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          id={`${idPrefix}-tab-${t.key}`}
          aria-selected={t.key === active}
          aria-controls={`${idPrefix}-panel-${t.key}`}
          tabIndex={t.key === active ? 0 : -1}
          className={t.key === active ? "tab on" : "tab"}
          onClick={() => onChange(t.key)}
          onKeyDown={(e) => {
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            const i = tabs.findIndex((x) => x.key === active);
            const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length]!;
            onChange(next.key);
            document.getElementById(`${idPrefix}-tab-${next.key}`)?.focus();
          }}
        >
          {t.label}
          {t.count !== undefined && <span className="n">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function TabPanel({ idPrefix, tab, active, children }: { idPrefix: string; tab: string; active: string; children: ReactNode }) {
  if (tab !== active) return null;
  return (
    <div className="u-display-flex u-flex-direction-column u-gap-sp-5" role="tabpanel" id={`${idPrefix}-panel-${tab}`} aria-labelledby={`${idPrefix}-tab-${tab}`}>
      {children}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, voice, children, actions }: { icon: LucideIcon; title: string; voice?: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="empty">
      <span className="og-accent" aria-hidden="true">
        <span></span>
        <span></span>
        <span></span>
      </span>
      <Icon className="ic" aria-hidden="true" />
      <h3>{title}</h3>
      {voice && <p className="voice">{voice}</p>}
      {children && <p>{children}</p>}
      {actions && <div className="acts">{actions}</div>}
    </div>
  );
}

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Value to sort by; a column without one is not sortable. */
  sort?: (row: T) => string | number | null;
  numeric?: boolean;
}

export function DataTable<T>({ label, columns, rows, rowKey, empty, selectedKey, compact = false }: { label: string; columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string; empty: ReactNode; selectedKey?: string | null; compact?: boolean }) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const sorted = useMemo(() => {
    const col = sort && columns.find((c) => c.key === sort.key);
    if (!sort || !col?.sort) return rows;
    const by = col.sort;
    return [...rows].sort((a, b) => {
      const x = by(a);
      const y = by(b);
      if (x === y) return 0;
      if (x === null) return 1;
      if (y === null) return -1;
      return (x < y ? -1 : 1) * sort.dir;
    });
  }, [rows, sort, columns]);

  if (!rows.length) return <div className="tbl-wrap">{empty}</div>;
  return (
    <div className="tbl-wrap" tabIndex={0} role="region" aria-label={tr("ui.scrollable", { label })}>
      <table className={compact ? "tbl tbl-compact" : "tbl"} aria-label={label}>
        <thead>
          <tr>
            {columns.map((c) => {
              const dir = sort?.key === c.key ? sort.dir : 0;
              return (
                <th key={c.key} className={c.numeric ? "num" : undefined} aria-sort={c.sort ? (dir === 1 ? "ascending" : dir === -1 ? "descending" : "none") : undefined}>
                  {c.sort ? (
                    <button
                      type="button"
                      className="th-sort"
                      onClick={() => setSort(dir === 1 ? { key: c.key, dir: -1 } : dir === -1 ? null : { key: c.key, dir: 1 })}
                    >
                      {c.header}
                      {dir === 1 && <ArrowUp className="ic ic-sm" aria-hidden="true" />}
                      {dir === -1 && <ArrowDown className="ic ic-sm" aria-hidden="true" />}
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={rowKey(row)} className={selectedKey === rowKey(row) ? "sel" : undefined}>
              {columns.map((c) => (
                <td key={c.key} className={c.numeric ? "num" : undefined}>
                  {c.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const CHECK_ICON = { pass: CircleCheck, fail: CircleX, unknown: CircleDashed } as const;
const CHECK_CLASS = { pass: "rc-pass", fail: "rc-fail", unknown: "rc-unk" } as const;
const CHECK_WORD = {
  get pass() {
    return tr("ui.check.pass");
  },
  get fail() {
    return tr("ui.check.fail");
  },
  get unknown() {
    return tr("ui.check.unknown");
  },
};

/**
 * One readiness checklist for every gate (launch a competition, submit an application, release a
 * tranche). Each line is a state icon, a label, the reason and a link to the screen that fixes it.
 * `unknown` is its own state and is never shown as a pass or a fail.
 */
export function ReadinessChecklist({ checklist, title }: { checklist: Checklist; title?: string }) {
  const { pass, fail, unknown } = checklist.summary;
  const total = checklist.items.length;
  const SumIcon = checklist.ready ? CircleCheck : fail > 0 ? CircleX : CircleDashed;
  return (
    <div className="rc">
      <div className={`rc-sum ${checklist.ready ? "rc-pass" : fail > 0 ? "rc-fail" : "rc-unk"}`} role="status">
        <SumIcon className="ic ic-md" aria-hidden="true" />
        <span>
          {title ? `${title}: ` : ""}
          {tr("ui.ofChecksPass", { pass, total })}
          {fail > 0 ? ` · ${tr("ui.toFix", { fail })}` : ""}
          {unknown > 0 ? ` · ${tr("ui.unknown", { unknown })}` : ""}
        </span>
      </div>
      <ul>
        {checklist.items.map((item) => {
          const Icon = CHECK_ICON[item.state];
          return (
            <li key={item.key} className={`rc-row ${CHECK_CLASS[item.state]}${item.key === "payee" ? " userback-block" : ""}`}>
              <Icon className="ic" role="img" aria-label={CHECK_WORD[item.state]} />
              <div>
                <div className="l">{item.label}</div>
                {item.reason && <div className="r">{item.reason}</div>}
              </div>
              {item.fixHref ? (
                <Link to={item.fixHref} className="fix">
                  {tr("ui.fix")}
                </Link>
              ) : (
                <span />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** A detail that only names a record (an id, bare or prefixed), not a problem a person can read. */
const ID_ONLY = /^(?:[a-z]+_)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Field-level problems from a 400 or 422, keyed by the path the API names. The API gives each as
 * `{ code, field, detail }`; the mocks and older answers as `{ field | path, message }`. Both read the
 * same here. A detail that is only a record's id is a reference, not a problem, and is left out.
 */
export function problemsOf(error: unknown): FieldProblem[] {
  if (!(error instanceof ApiError)) return [];
  return error.errors.flatMap((e): FieldProblem[] => {
    if (typeof e !== "object" || e === null) return [];
    const o = e as { path?: unknown; field?: unknown; message?: unknown; detail?: unknown };
    const message = typeof o.message === "string" ? o.message : typeof o.detail === "string" && !ID_ONLY.test(o.detail.trim()) ? o.detail : null;
    if (message === null) return [];
    return [{ ...(typeof o.path === "string" ? { path: o.path } : {}), ...(typeof o.field === "string" ? { field: o.field } : {}), message }];
  });
}

export const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : tr("ui.somethingWentWrongTryAgain"));

export function ErrorBanner({ error, onRetry, title = tr("ui.thatDidNotWork") }: { error: unknown; onRetry?: () => void; title?: string }) {
  const problems = problemsOf(error);
  return (
    <div className="bnr bnr-dng" role="alert">
      <TriangleExclamationPoint className="ic" aria-hidden="true" />
      <div>
        <div className="t">{title}</div>
        <div className="d">{errorMessage(error)}</div>
        {problems.length > 0 && (
          <ul className="d u-list-style-disc u-padding-left-18px">
            {problems.map((p, i) => (
              <li key={i}>
                {(p.path ?? p.field) ? <span className="mono">{p.path ?? p.field}</span> : null} {p.message}
              </li>
            ))}
          </ul>
        )}
      </div>
      {onRetry && (
        <button type="button" className="btn btn-sm btn-secondary act" onClick={onRetry}>
          <RefreshCw className="ic" aria-hidden="true" />
          {tr("ui.tryAgain")}
        </button>
      )}
    </div>
  );
}

/**
 * A banner. When it appears because of something the person just did (a save, an upload), its
 * words are spoken through the page's live region, since a status element that is itself new is
 * not reliably read (WCAG 4.1.3); the banner's own region is quiet so nothing is said twice.
 * A banner that is part of the page as it loads is read with the page, not announced.
 */
export function Notice({ tone = "info", title, children }: { tone?: "info" | "ok" | "warn" | "neu"; title: string; children?: ReactNode }) {
  const Icon = tone === "ok" ? CircleCheck : tone === "warn" ? TriangleExclamationPoint : Info;
  const box = useRef<HTMLDivElement>(null);
  const said = typeof children === "string" ? children : null;
  useEffect(() => {
    if (actedRecently()) announce([title, box.current?.querySelector(".d")?.textContent].filter(Boolean).join(". "));
  }, [title, said]);
  return (
    <div ref={box} className={`bnr bnr-${tone}`} role="status" aria-live="off">
      <Icon className="ic" aria-hidden="true" />
      <div>
        <div className="t">{title}</div>
        {children && <div className="d">{children}</div>}
      </div>
    </div>
  );
}

/** Inline feedback next to a Save button. "Saving…", then a check and when it was saved. */
export function SaveNote({ state, savedText }: { state: "idle" | "saving" | "saved"; savedText?: string }) {
  const [tick, setTick] = useState(0);
  const savedAt = useRef<number | null>(null);
  useEffect(() => {
    if (state !== "saved") return;
    savedAt.current = Date.now();
    const id = window.setInterval(() => setTick((n) => n + 1), 10000);
    return () => window.clearInterval(id);
  }, [state]);
  if (state === "idle") return null;
  return (
    <span className="notice" role="status" aria-live="polite">
      {state === "saving" && tr("ui.saving")}
      {state === "saved" && (
        <>
          <CircleCheck className="ic text-ok check-draw" aria-hidden="true" />
          <SavedPhrase lead={savedText} at={savedAt.current} tick={tick} />
        </>
      )}
    </span>
  );
}

function SavedPhrase({ lead, at, tick: _tick }: { lead: string | undefined; at: number | null; tick: number }) {
  const when = !at || Date.now() - at < 10000 ? tr("ui.savedJustNow") : relative(at);
  if (!lead) return when;
  return (
    <>
      <span>{lead}</span>
      {" · "}
      {when}
    </>
  );
}

function relative(at: number): string {
  const seconds = Math.round((Date.now() - at) / 1000);
  const format = new Intl.RelativeTimeFormat(getLocale(), { numeric: "auto" });
  if (seconds < 60) return format.format(-seconds, "second");
  return format.format(-Math.round(seconds / 60), "minute");
}

/** Counts up to `value` over 320ms. Reduced motion shows the number at once. */
export function AnimatedNumber({ value }: { value: number }) {
  const shown = useRef(value);
  const [display, setDisplay] = useState(value);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      shown.current = value;
      setDisplay(value);
      return;
    }
    const from = shown.current;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 320);
      const next = Math.round(from + (value - from) * (1 - (1 - t) ** 3));
      shown.current = next;
      setDisplay(next);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <span className="num">{display.toLocaleString(getLocale())}</span>;
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="notice stack-8" role="status" aria-busy="true">
      <span className="skeleton" aria-hidden="true"></span>
      <span className="skeleton skeleton-short" aria-hidden="true"></span>
      <span className="sr">{label}…</span>
    </div>
  );
}

/** A labelled form field on the design's `.fld` markup. `children` is the control; give it `id`. */
/** The ARIA a Field's control carries: what the label's asterisk and the messages below say, in words. */
type ControlAria = { id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean | "true" | "false"; "aria-required"?: boolean | "true" | "false"; required?: boolean };

/**
 * Ties the field's control (the child whose id is the label's `htmlFor`) to what the field says
 * about it: required (the asterisk is only visual), invalid, and the help or error text below it
 * (WCAG 1.3.1, 3.3.1, 3.3.2). Ids the control already points at are kept, except this field's own
 * help and error ids, which only point at text that is on the page.
 */
function wireControl(children: ReactNode, id: string, { required, help, error }: { required: boolean; help: boolean; error: boolean }): ReactNode {
  return Children.map(children, (child) => {
    if (!isValidElement<ControlAria>(child) || child.props.id !== id) return child;
    const own = [`${id}-help`, `${id}-err`];
    const kept = (child.props["aria-describedby"] ?? "").split(/\s+/).filter((t) => t && !own.includes(t));
    const describedBy = [...kept, ...(error ? [`${id}-err`] : help ? [`${id}-help`] : [])].join(" ") || undefined;
    return cloneElement(child as ReactElement<ControlAria>, {
      "aria-describedby": describedBy,
      ...(error ? { "aria-invalid": true } : {}),
      ...(required && !child.props.required ? { "aria-required": true } : {}),
    });
  });
}

export function Field({ id, label, help, error, required = false, children }: { id: string; label: string; help?: ReactNode; error?: string | null; required?: boolean; children: ReactNode }) {
  return (
    <div className="fld">
      <label className="lbl" htmlFor={id}>
        {label}
        {required && (
          <span className="req" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {wireControl(children, id, { required, help: !!help, error: !!error })}
      {help && !error && (
        <span className="help" id={`${id}-help`}>
          {help}
        </span>
      )}
      {error && (
        <span className="err-msg" id={`${id}-err`} role="alert">
          <TriangleExclamationPoint className="ic ic-sm" aria-hidden="true" />
          {error}
        </span>
      )}
    </div>
  );
}

/** The message the API gave for one field, if any. Paths match by suffix (`stages.0.key`, `handle`). */
export function problemFor(error: unknown, path: string): string | null {
  const hit = problemsOf(error).find((p) => (p.path ?? p.field ?? "") === path || (p.path ?? p.field ?? "").endsWith(`.${path}`) || (p.path ?? p.field ?? "").endsWith(`/${path}`));
  return hit?.message ?? null;
}
