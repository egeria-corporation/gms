// SPDX-License-Identifier: AGPL-3.0-only
// The loud tier of a celebration. Quiet motion already lives on the controls, and the warm tier
// is a toast. This one is a dialog, and it opens only when the caller already has the server's
// confirmation. It shows once per browser profile.
import { useEffect, useId, useState } from "react";
import { Check } from "lucide-react";
import { Dialog } from "./Dialog.tsx";
import { JourneyTimeline, type JourneyStage } from "./JourneyTimeline.tsx";

export interface MomentPerson {
  name: string;
}

const PIECES = [0, 1, 2, 3, 4, 5];

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? "")
    .join("")
    .toUpperCase();

const remember = (key: string) => {
  try {
    localStorage.setItem(key, "1");
  } catch {
    // A private window can refuse storage. The dialog still shows this once.
  }
};

const seen = (key: string) => {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
};

export function Moment({
  id,
  openWhen,
  title,
  closeLabel,
  nextLabel,
  next = [],
  people = [],
}: {
  id: string;
  /** True only after the server has confirmed the transition. */
  openWhen: boolean;
  title: string;
  closeLabel: string;
  nextLabel: string;
  next?: JourneyStage[];
  /** People already on the payload. The dialog does not look anyone up. */
  people?: MomentPerson[];
}) {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const key = `gms.moment.${id}`;

  useEffect(() => {
    if (!openWhen || seen(key)) return;
    setCelebrate(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    setOpen(true);
    // Written after this effect, so React's development replay (which clears the timer) does not
    // record the moment as seen before it has actually opened.
    const timer = window.setTimeout(() => remember(key), 0);
    return () => window.clearTimeout(timer);
  }, [openWhen, key]);

  useEffect(() => {
    if (!open) return;
    const node = document.getElementById(titleId);
    // The dialog focuses its first button after this effect. The headline wins on the next turn.
    const timer = window.setTimeout(() => node?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [open, titleId]);

  const close = () => {
    remember(key);
    setOpen(false);
  };

  return (
    <Dialog open={open} onClose={close} labelledBy={titleId}>
      <div className="moment">
        <div className="moment-bar" aria-hidden="true" />
        {celebrate && (
          <div className="confetti" aria-hidden="true">
            {PIECES.map((n) => (
              <span key={n} />
            ))}
          </div>
        )}
        <div className="hd">
          <Check className="ic text-ok" aria-hidden="true" />
          <h2 id={titleId} tabIndex={-1}>
            {title}
          </h2>
          <button type="button" className="btn btn-sm btn-ghost" onClick={close}>
            {closeLabel}
          </button>
        </div>
        {people.length > 0 && (
          <div className="bd row">
            {people.map((p) => (
              <span key={p.name} className="av" role="img" aria-label={p.name}>
                {initials(p.name)}
              </span>
            ))}
          </div>
        )}
        {next.length > 0 && (
          <div className="bd">
            <h3 className="eyebrow">{nextLabel}</h3>
            <JourneyTimeline stages={next} />
          </div>
        )}
      </div>
    </Dialog>
  );
}
