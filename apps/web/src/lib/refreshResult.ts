// SPDX-License-Identifier: AGPL-3.0-only
// A refresh button's result: a spinner while the reload is in flight, then a short note.
import { useEffect, useRef, useState } from "react";
import { announce } from "./announce.ts";
import { appNow } from "./now.ts";
import { getLocale } from "../i18n/current.ts";

export function useRefreshResult(
  refreshing: boolean,
  signature: string,
  text: { same: string; changed: (time: string) => string },
): { busy: boolean; note: string | null; start: () => void } {
  const phase = useRef<"idle" | "wait" | "busy">("idle");
  const before = useRef("");
  const seen = useRef(0);
  const labels = useRef(text);
  labels.current = text;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (phase.current === "idle") return;
    seen.current += 1;
    if (refreshing) phase.current = "busy";
    const settled = (phase.current === "busy" && !refreshing) || (seen.current >= 2 && !refreshing);
    if (!settled) return;
    phase.current = "idle";
    setBusy(false);
    const time = appNow().toLocaleTimeString(getLocale(), { hour: "numeric", minute: "2-digit" });
    const words = before.current === signature ? labels.current.same : labels.current.changed(time);
    setNote(words);
    announce(words);
  }, [refreshing, signature]);

  return {
    busy,
    note,
    start() {
      before.current = signature;
      seen.current = 0;
      phase.current = "wait";
      setBusy(true);
      setNote(null);
    },
  };
}
