// SPDX-License-Identifier: AGPL-3.0-only
// Jump to a place the open role can already reach: the rail, the person's workspaces, and a short
// list of applications the shell has loaded. It does not search anything the rail hides.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { translator } from "../i18n/index.tsx";
import { actOnEnter } from "../lib/keys.ts";
import { useServices } from "../app/services.tsx";

const tr = translator("shared");

export interface PalettePlace {
  id: string;
  label: string;
  to: string;
}

export interface PaletteApplication {
  id: string;
  title: string;
  to: string;
}

export function CommandPalette({
  open,
  places,
  applications,
  onClose,
}: {
  open: boolean;
  places: PalettePlace[];
  applications: PaletteApplication[];
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { meState } = useServices();
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const workspaces = meState.status === "ready" ? meState.me.workspaces : [];
  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (label: string) => label.toLowerCase().includes(q);
    const rows: { id: string; group: string; label: string; to: string }[] = [];
    for (const place of places) {
      if (match(place.label)) rows.push({ id: `place-${place.id}`, group: tr("shells.places"), label: place.label, to: place.to });
    }
    for (const ws of workspaces) {
      if (match(ws.name)) rows.push({ id: `ws-${ws.id}`, group: tr("shells.workspaces"), label: ws.name, to: `/w/${ws.handle}` });
    }
    for (const app of applications) {
      if (match(app.title)) rows.push({ id: `app-${app.id}`, group: tr("shells.applications"), label: app.title, to: app.to });
    }
    return rows;
  }, [applications, places, query, workspaces]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
    input.current?.focus();
  }, [open]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  if (!open) return null;

  const go = (to: string) => {
    onClose();
    navigate(to);
  };
  const groups = [...new Set(items.map((item) => item.group))];

  return (
    <div className="palette" onMouseDown={onClose}>
      <div
        className="palette-box"
        role="dialog"
        aria-label={tr("shells.commandPalette")}
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            onClose();
          }
        }}
      >
        <div className="search">
          <input
            ref={input}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={items[active] ? `${listId}-${items[active].id}` : undefined}
            aria-autocomplete="list"
            placeholder={tr("shells.searchHint")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                onClose();
              } else if (event.key === "ArrowDown") {
                event.preventDefault();
                setActive((n) => Math.min(items.length - 1, n + 1));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setActive((n) => Math.max(0, n - 1));
              } else if (actOnEnter(event) && items[active]) {
                go(items[active].to);
              }
            }}
          />
        </div>
        <div className="palette-list" id={listId} role="listbox" aria-label={tr("shells.commandPalette")}>
          {items.length === 0 && <p className="small muted">{tr("shells.noMatches")}</p>}
          {groups.map((group) => (
            <div key={group} role="group" aria-label={group}>
              {group}
              {items
                .filter((item) => item.group === group)
                .map((item) => {
                  const index = items.indexOf(item);
                  return (
                    <button
                      key={item.id}
                      id={`${listId}-${item.id}`}
                      type="button"
                      role="option"
                      tabIndex={-1}
                      aria-selected={index === active}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => go(item.to)}
                    >
                      {item.label}
                    </button>
                  );
                })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
