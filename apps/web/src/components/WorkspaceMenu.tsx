// SPDX-License-Identifier: AGPL-3.0-only
// Workspace switcher: the top bar's workspace button and the menu it opens (design board P5).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { Check, ChevronDown, LogOut, Plus } from "lucide-react";
import { roleTitle, type MeWorkspace } from "../api/client.ts";
import { useServices } from "../app/services.tsx";
import { LanguageMenuItems, useMenuRefocus } from "./LanguageSwitcher.tsx";

import { translator } from "../i18n/index.tsx";

const t = translator("shared");
function acronym(name: string): string {
  return name
    .split(/\s+/)
    .filter((w) => /^[A-Z]/.test(w))
    .map((w) => w[0])
    .join("")
    .slice(0, 4);
}

function Item({ ws, current, onPick }: { ws: MeWorkspace; current: boolean; onPick: () => void }) {
  const funder = ws.kind === "funder";
  return (
    <li role="none">
      <Link className={["u-display-grid u-grid-template-columns-36px-minmax-0-1fr-auto u-gap-sp-3 u-align-items-center u-padding-10px u-r-sm u-text-decoration-none color-inherit", current ? "u-background-og-teal-soft" : ""].filter(Boolean).join(" ")}
        to={`/w/${ws.handle}`}
        role="menuitem"
        aria-current={current ? "true" : undefined}
        onClick={onPick}

      >
        <span className={["u-width-sp-9 u-height-sp-9 u-r-sm u-display-inline-flex u-align-items-center u-justify-content-center fs-xs u-font-weight-800 u-letter-spacing-04em", funder ? "u-background-og-navy-dark" : "u-bg-blue-light", funder ? "u-color-og-white" : "u-c-info"].filter(Boolean).join(" ")}
          aria-hidden="true"

        >
          {acronym(ws.name)}
        </span>
        <span className="u-display-flex u-flex-direction-column u-gap-2px u-min-width-0">
          <span className="b u-color-og-navy-dark">
            {ws.name}
          </span>
          <span className="small muted">
            {current ? `${t("workspaceMenu.current")} · ` : ""}
            {roleTitle(ws.role)}
          </span>
        </span>
        <span className="u-display-flex u-align-items-center u-gap-sp-2">
          <span className="role">{funder ? t("workspaceMenu.funder") : t("workspaceMenu.applicant")}</span>
          {current && <Check className="ic u-color-og-teal-dark" aria-hidden="true" />}
        </span>
      </Link>
    </li>
  );
}

/** The menu's items, the language choice included, in the order the arrow keys move through them. */
const MENU_ITEMS = '[role="menuitem"], [role="menuitemradio"]';

export function WorkspaceMenu({ currentHandle, children }: { currentHandle: string; children: ReactNode }) {
  const { meState, auth } = useServices();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useMenuRefocus();

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>(MENU_ITEMS)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const items = Array.from(menu.current?.querySelectorAll<HTMLElement>(MENU_ITEMS) ?? []);
        const i = items.indexOf(document.activeElement as HTMLElement);
        items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length]?.focus();
        e.preventDefault();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const me = meState.status === "ready" ? meState.me : null;
  return (
    <div className="u-position-relative">
      <button
        ref={button}
        id="ws-menu-button"
        type="button"
        className="ws"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="ws-menu"
        onClick={() => setOpen((v) => !v)}
      >
        {children}
        <ChevronDown className="ic" aria-hidden="true" />
      </button>
      {open && (
        <>
          <div className="ovl u-padding-0 u-background-rgba-13-42-67-35" onMouseDown={() => setOpen(false)} />
          <div
            ref={menu}
            id="ws-menu"
            role="menu"
            aria-label={t("workspaceMenu.switchWorkspace")}
            className="card u-position-absolute u-top-sp-11 u-left-0 u-z-index-6 u-width-440px u-max-width-calc-100vw-sp-8 u-box-shadow-0-24px-64px-rgba-13-42-67-3 u-overflow-hidden u-font-weight-400"

          >
            <div className="u-padding-14px-sp-4-10px u-border-bottom-1px-solid-og-gray-200 u-display-flex u-align-items-center u-justify-content-space-between u-gap-sp-2"
            >
              <span className="eyebrow">{t("workspaceMenu.yourWorkspaces")}</span>
              <span className="small muted">{me?.email}</span>
            </div>
            {/* A menu owns menu items only: the list is layout here (role none), not a list. */}
            <ul className="u-display-flex u-flex-direction-column u-padding-6px" role="none">
              {me?.workspaces.map((ws) => (
                <Item key={ws.id} ws={ws} current={ws.handle === currentHandle} onPick={() => setOpen(false)} />
              ))}
              {meState.status === "loading" && (
                <li role="none" className="small muted u-padding-10px" aria-busy="true">
                  {t("workspaceMenu.loadingWorkspaces")}
                </li>
              )}
              {meState.status === "error" && (
                <li role="none" className="err-msg u-padding-10px">
                  <span role="alert">{t("workspaceMenu.yourWorkspacesCouldNotBe")}</span>
                </li>
              )}
            </ul>
            <div className="u-padding-10px-sp-4-sp-3 u-border-top-1px-solid-og-gray-200 u-display-flex u-align-items-center u-justify-content-space-between u-gap-sp-3 fs-sm"
            >
              <Link className="u-fw-700 u-display-inline-flex u-align-items-center u-gap-6px"
                to="/onboarding/funder"
                role="menuitem"
                onClick={() => setOpen(false)}

              >
                <Plus className="ic" aria-hidden="true" />
                {t("workspaceMenu.createAFunderWorkspace")}
              </Link>
              <Link className="u-fw-700 u-display-inline-flex u-align-items-center u-gap-6px"
                to="/onboarding/applicant"
                role="menuitem"
                onClick={() => setOpen(false)}

              >
                <Plus className="ic" aria-hidden="true" />
                {t("workspaceMenu.linkAnApplicantOrganization")}
              </Link>
              <button
                type="button"
                role="menuitem"
                className="btn btn-sm btn-ghost"
                onClick={async () => {
                  setOpen(false);
                  await auth.signOut();
                  navigate("/signin");
                }}
              >
                <LogOut className="ic" aria-hidden="true" />
                {t("workspaceMenu.signOut")}
              </button>
            </div>
            <LanguageMenuItems onChosen={() => setOpen(false)} />
          </div>
        </>
      )}
    </div>
  );
}
