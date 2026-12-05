// SPDX-License-Identifier: AGPL-3.0-only
// One line of facts, separated by a middle dot. Empty parts are left out, so a missing date does
// not leave a dangling separator.
import type { ReactNode } from "react";

export function MetaLine({ parts }: { parts: readonly (ReactNode | null | undefined | false | "")[] }) {
  const shown = parts.filter((p) => p !== null && p !== undefined && p !== false && p !== "");
  if (shown.length === 0) return null;
  return (
    <div className="meta">
      {shown.map((part, i) => (
        <span key={i}>
          {i > 0 && <span aria-hidden="true"> · </span>}
          {part}
        </span>
      ))}
    </div>
  );
}
