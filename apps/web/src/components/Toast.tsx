// SPDX-License-Identifier: AGPL-3.0-only
// A short confirmation that goes away on its own. Undo is offered only when the caller already
// has the reverse action. Deletes, sends, decisions and payments stay on a dialog.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { translator } from "../i18n/index.tsx";

const tr = translator("shared");

export interface ToastInput {
  message: string;
  /** A second line, in the emphasis face. Present on the warm tier. */
  voice?: string;
  onUndo?: () => void;
}

interface Item extends ToastInput {
  id: number;
}

const Ctx = createContext<((input: ToastInput) => void) | null>(null);

/** Shows a toast. A no-op when the screen is rendered outside the app shell. */
export function useToast(): (input: ToastInput) => void {
  return useContext(Ctx) ?? (() => {});
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Item[]>([]);
  const next = useRef(1);
  const push = useCallback((input: ToastInput) => {
    const id = next.current++;
    setItems((list) => [...list, { ...input, id }]);
  }, []);
  const dismiss = useCallback((id: number) => setItems((list) => list.filter((item) => item.id !== id)), []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="toaster" aria-live="polite">
        {items.map((item) => (
          <ToastView key={item.id} item={item} onDone={() => dismiss(item.id)} />
        ))}
      </div>
    </Ctx.Provider>
  );
}

function ToastView({ item, onDone }: { item: Item; onDone: () => void }) {
  const [paused, setPaused] = useState(false);
  const left = useRef(6000);
  const started = useRef(0);
  useEffect(() => {
    if (paused) return;
    started.current = Date.now();
    const timer = window.setTimeout(onDone, left.current);
    return () => {
      left.current = Math.max(0, left.current - (Date.now() - started.current));
      window.clearTimeout(timer);
    };
  }, [paused, onDone]);
  return (
    <div
      className={item.voice ? "toast toast-warm" : "toast"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false);
      }}
    >
      <span className="grow">{item.message}</span>
      {item.voice ? <p className="voice">{item.voice}</p> : null}
      {item.onUndo && (
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() => {
            item.onUndo?.();
            onDone();
          }}
        >
          {tr("toast.undo")}
        </button>
      )}
    </div>
  );
}
