// SPDX-License-Identifier: AGPL-3.0-only
// A persistent note that the workspaces on screen are fixtures. Hidden inside /embed/*, which
// other sites frame and which must not carry the host product's chrome.
import { useState } from "react";
import { Info } from "lucide-react";
import { translator } from "../i18n/index.tsx";

const t = translator("shared");

export function DemoRibbon() {
  const [open, setOpen] = useState(false);
  return (
    <div className="gms demo-ribbon-host">
      <p className="demo-ribbon" role="note" aria-label={t("demo.ribbon")}>
        <Info className="ic ic-sm" aria-hidden="true" />
        <span className="b">{t("demo.ribbon")}</span>
        <button type="button" aria-expanded={open} aria-controls="demo-data-help" onClick={() => setOpen((v) => !v)}>
          {t("demo.ribbonAbout")}
        </button>
        <span id="demo-data-help" className={open ? undefined : "sr"}>
          {t("demo.ribbonHelp")}
        </span>
      </p>
    </div>
  );
}
