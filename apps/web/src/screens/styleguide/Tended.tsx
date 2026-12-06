// SPDX-License-Identifier: AGPL-3.0-only
// The Tended primitives, rendered once so the component board shows them beside the older specimens.
import { useState } from "react";
import { Inbox } from "lucide-react";
import { useToast } from "../../components/Toast.tsx";
import { StatusBadge } from "../../components/status.tsx";
import { AnimatedNumber, EmptyState, SaveNote } from "../../components/ui.tsx";

export function Tended() {
  const toast = useToast();
  const [save, setSave] = useState<"idle" | "saving" | "saved">("idle");
  const [status, setStatus] = useState<"draft" | "submitted">("draft");
  const [count, setCount] = useState(12);
  return (
    <section className="card" aria-labelledby="tended-h">
      <div className="card-h">
        <div>
          <h3 id="tended-h">Tended</h3>
          <p className="small muted">Buttons, cards, the rail, a toast, a skeleton, an empty state, the save note, a status change, and a number.</p>
        </div>
      </div>
      <div className="card-b stack-20">
        <div className="row">
          <button type="button" className="btn btn-primary">
            Primary
          </button>
          <button type="button" className="btn btn-secondary">
            Secondary
          </button>
          <span className="bdg bdg-ok">
            <Inbox className="ic" aria-hidden="true" />
            Open
          </span>
        </div>
        <div className="grid-2">
          <div className="card">
            <div className="card-h">
              <h3>A static card</h3>
            </div>
            <div className="card-b">
              <p>It rests on the canvas. It does not rise.</p>
            </div>
          </div>
          <a className="card" href="#tended-h">
            <div className="card-h">
              <h3>A card you can open</h3>
            </div>
            <div className="card-b">
              <p>This one rises when the pointer is over it.</p>
            </div>
          </a>
        </div>
        <div className="row">
          <nav className="rail" aria-label="Sample rail">
            <ul>
              <li>
                <a className="on" href="#tended-h">
                  Today
                </a>
              </li>
              <li>
                <a href="#tended-h">
                  Applications <span className="count">4</span>
                </a>
              </li>
              <li>
                <a href="#tended-h">
                  Approvals <span className="count wait">2</span>
                </a>
              </li>
            </ul>
          </nav>
          <div className="stack-8">
            <div className="notice stack-8">
              <span className="skeleton"></span>
              <span className="skeleton skeleton-short"></span>
            </div>
            <EmptyState icon={Inbox} title="Nothing is waiting" voice="When an application arrives, it will wait here.">
              The accent bar and the line under the title are the empty state.
            </EmptyState>
          </div>
        </div>
        <div className="row">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setSave("saving");
              window.setTimeout(() => setSave("saved"), 400);
            }}
          >
            Save
          </button>
          <SaveNote state={save} />
          <StatusBadge kind="application" status={status} />
          <button type="button" className="btn btn-ghost" onClick={() => setStatus(status === "draft" ? "submitted" : "draft")}>
            Change status
          </button>
          <span className="stat-v">
            <AnimatedNumber value={count} />
          </span>
          <button type="button" className="btn btn-ghost" onClick={() => setCount(count + 36)}>
            Add
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => toast({ message: "Archived", onUndo: () => toast({ message: "Restored" }) })}
          >
            Show a toast
          </button>
        </div>
      </div>
    </section>
  );
}
