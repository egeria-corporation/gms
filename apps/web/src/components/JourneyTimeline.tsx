// SPDX-License-Identifier: AGPL-3.0-only
// The applicant-facing stages of one application, in the order and with the labels the API sent.
import { Check, Circle, CircleDashed } from "lucide-react";

export interface JourneyStage {
  key: string;
  label: string;
  state: "done" | "current" | "upcoming";
  /** A date phrase the caller already translated. Omitted once the stage is done. */
  when?: string;
}

/** Maps a status payload's stages onto the timeline, keeping the funder's own stage names. */
export function toJourney(
  stages: { key: string; label: string; closes?: string | null; state: JourneyStage["state"] }[],
  whenOf: (closes: string) => string,
): JourneyStage[] {
  return stages.map((s) => ({
    key: s.key,
    label: s.label,
    state: s.state,
    ...(s.closes && s.state !== "done" ? { when: whenOf(s.closes) } : {}),
  }));
}

export function JourneyTimeline({ stages }: { stages: JourneyStage[] }) {
  return (
    <ol className="journey">
      {stages.map((s) => (
        <li key={s.key} aria-current={s.state === "current" ? "step" : undefined}>
          {s.state === "done" ? <Check className="ic ic-sm" aria-hidden="true" /> : s.state === "current" ? <Circle className="ic ic-sm" aria-hidden="true" /> : <CircleDashed className="ic ic-sm" aria-hidden="true" />}
          <span>{s.label}</span>
          {s.when ? <span className="small muted">{s.when}</span> : null}
        </li>
      ))}
    </ol>
  );
}
