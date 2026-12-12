// SPDX-License-Identifier: AGPL-3.0-only
// Committed against paid, as labeled bars or the same numbers in a table. The words sit in the
// segments. Color is a second cue. The table is the fallback when the bars are not readable.
import { useState } from "react";
import { Link } from "react-router";
import { TriangleExclamationPoint } from "lucide-react";
import { formatMinor } from "../../lib/format.ts";
import { t } from "./i18n.ts";

export interface MoneyBarRow {
  id: string;
  name: string;
  href?: string;
  committedMinor: number;
  paidMinor: number;
  /** The unpaid part of the commitment. Defaults to committed minus paid. */
  committedNotPaidMinor?: number;
  budgetMinor: number | null;
  overBudgetMinor?: number;
}

const unpaid = (row: MoneyBarRow) => row.committedNotPaidMinor ?? Math.max(0, row.committedMinor - row.paidMinor);

/** `ownBudget` is each program against its own budget. `across` shares one scale so programs compare. */
export function MoneyBars({ rows, empty, scale }: { rows: MoneyBarRow[]; empty: string; scale: "ownBudget" | "across" }) {
  const [asTable, setAsTable] = useState(false);
  if (rows.length === 0) return <p className="card-b muted">{empty}</p>;
  const across = Math.max(1, ...rows.map((row) => Math.max(row.budgetMinor ?? 0, row.committedMinor)));
  const width = (part: number, row: MoneyBarRow) => {
    const whole = scale === "ownBudget" ? (row.budgetMinor ?? 0) : across;
    return whole > 0 ? `${Math.min(100, (part / whole) * 100)}%` : "0%";
  };
  return (
    <div className="card-b u-display-flex u-flex-direction-column u-gap-14px">
      <div className="row">
        <button type="button" className="btn btn-sm btn-secondary" aria-pressed={asTable} onClick={() => setAsTable((on) => !on)}>
          {asTable ? t("funderAnalytics.showAsChart") : t("funderAnalytics.showAsTable")}
        </button>
      </div>
      {asTable ? (
        <div className="tbl-wrap" tabIndex={0} role="region" aria-label={t("funderAnalytics.committedVsPaidBy")}>
          <table className="tbl">
            <thead>
              <tr>
                <th>{t("funderAnalytics.program")}</th>
                <th className="num">{t("funderAnalytics.committed")}</th>
                <th className="num">{t("funderAnalytics.paid")}</th>
                <th className="num">{t("funderAnalytics.budget")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.href ? <Link to={row.href} className="b text-ink-900">{row.name}</Link> : row.name}</td>
                  <td className="num bar-amt">{formatMinor(row.committedMinor)}</td>
                  <td className="num bar-amt">{formatMinor(row.paidMinor)}</td>
                  <td className="num bar-amt">{row.budgetMinor === null ? "—" : formatMinor(row.budgetMinor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        rows.map((row) => {
          const over = (row.overBudgetMinor ?? 0) > 0;
          const paid = row.paidMinor;
          const rest = unpaid(row);
          const label =
            row.budgetMinor !== null
              ? t("funderAnalytics.paidCommittedOfBudget", { name: row.name, paid: formatMinor(paid), committed: formatMinor(rest), budget: formatMinor(row.budgetMinor) })
              : t("funderAnalytics.paidCommitted", { name: row.name, paid: formatMinor(paid), committed: formatMinor(rest) });
          return (
            <div className="bar-h" key={row.id}>
              <span className={over ? "b var-neg row" : "b"}>
                {over && <TriangleExclamationPoint className="ic" aria-hidden="true" />}
                {row.href ? (
                  <Link to={row.href} className="text-ink-900">
                    {row.name}
                  </Link>
                ) : (
                  row.name
                )}
              </span>
              <div className={over ? "trk labeled over" : "trk labeled"} role="img" aria-label={label}>
                {paid > 0 && (
                  <div className="f1" style={{ width: width(paid, row) }}>
                    <span className="seg-name">{t("funderAnalytics.paid")}</span>
                  </div>
                )}
                {rest > 0 && (
                  <div className="f2" style={{ width: width(rest, row) }}>
                    <span className="seg-name">{t("funderAnalytics.committed")}</span>
                  </div>
                )}
              </div>
              <span className={over ? "num bar-amt var-neg b" : "num bar-amt"}>
                {over ? t("funderAnalytics.over", { amount: formatMinor(row.overBudgetMinor ?? 0) }) : `${formatMinor(row.committedMinor)}${row.budgetMinor !== null ? ` / ${formatMinor(row.budgetMinor)}` : ""}`}
              </span>
            </div>
          );
        })
      )}
      <div className="row small muted u-gap-sp-4">
        <span className="row">
          <span className="swatch paid" aria-hidden="true" /> {t("funderDashboard.darkPaidFromPassport")}
        </span>
        <span className="row">
          <span className="swatch committed" aria-hidden="true" /> {t("funderDashboard.lightCommittedNotYet")}
        </span>
      </div>
    </div>
  );
}
