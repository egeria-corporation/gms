// SPDX-License-Identifier: AGPL-3.0-only
// Workspace shells: top bar + navigation rail around every funder and applicant screen.
// Markup and class names follow the design canvas (theme/app.css: .topbar, .rail, .shell, .phone-*).
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router";
import {
  Award,
  Banknote,
  Bell,
  BookOpen,
  Bot,
  Briefcase,
  Building,
  ChartColumn,
  ClipboardCheck,
  FileText,
  House,
  Inbox,
  Landmark,
  Layers,
  LayoutDashboard,
  Mail,
  Search,
  Gavel,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useApiQuery } from "../api/hooks.ts";
import { useApplicantQuery } from "../api/applicantHooks.ts";
import { useWorkspace, type Workspace } from "../app/workspace.tsx";
import { panelDecisionsPath } from "../lib/panelNav.ts";
import { hiddenFunderRailItems } from "../lib/roles.ts";
import { CommandPalette, type PaletteApplication, type PalettePlace } from "./CommandPalette.tsx";
import { WorkspaceMenu } from "./WorkspaceMenu.tsx";
import { FundSwitcher } from "./FundSwitcher.tsx";
import { Notice } from "./ui.tsx";

import { translator, type Key } from "../i18n/index.tsx";


const t = translator("shared");

/**
 * Each rail item's label is its identity (screens name the current one with `active`, roles hide
 * items by it) and stays English; this is what the person reads, in their language.
 */
const RAIL_LABEL: Record<string, Key<"shared">> = {
  "Dashboard": "shells.rail.dashboard",
  "Programs": "shells.rail.programs",
  "Opportunities": "shells.rail.opportunities",
  "Applications": "shells.rail.applications",
  "Reviews": "shells.rail.reviews",
  "Panel & decisions": "shells.rail.panelDecisions",
  "Awards": "shells.rail.awards",
  "Payments": "shells.rail.payments",
  "Reporting": "shells.rail.reporting",
  "Grantees": "shells.rail.grantees",
  "Analytics": "shells.rail.analytics",
  "Communications": "shells.rail.communications",
  "Approvals": "shells.rail.approvals",
  "Settings": "shells.rail.settings",
  "Organization": "shells.rail.organization",
  "Find funding": "shells.rail.findFunding",
  "Awarded funding": "shells.rail.awardedFunding",
  "Funding summary": "shells.rail.fundingSummary",
  "Reports": "shells.rail.reports",
  "Answer library": "shells.rail.answerLibrary",
  "Funders": "shells.rail.funders",
  "Team & access": "shells.rail.teamAccess",
  "Home": "shells.rail.home",
  "Apply": "shells.rail.apply",
  "Org": "shells.rail.org",
};
export const railLabel = (label: string): string => (RAIL_LABEL[label] ? t(RAIL_LABEL[label]) : label);
export interface RailItem {
  label: string;
  icon: LucideIcon;
  /** Path under `/w/:handle`. */
  path: string;
  count?: number;
  /** Funder rail group. The identity label stays English; the group is what the person reads. */
  group?: "daily" | "plan" | "people";
  /** Shown instead of `railLabel(label)`. The identity `label` stays the English key. */
  textKey?: Key<"shared">;
}
const railText = (item: Pick<RailItem, "label" | "textKey">): string => (item.textKey ? t(item.textKey) : railLabel(item.label));

const RAIL_GROUP: Record<NonNullable<RailItem["group"]>, Key<"shared">> = {
  daily: "shells.rail.daily",
  plan: "shells.rail.plan",
  people: "shells.rail.people",
};

interface ShellProps {
  /** Label of the rail item to mark current. */
  active: string;
  /** Rendered after the shell, above the page: dialogs and overlays. */
  overlay?: ReactNode;
  children: ReactNode;
}

export function tenantStyle(ws: Workspace): CSSProperties {
  return { "--tenant": ws.brand.accent, "--on-tenant": ws.brand.onAccent } as CSSProperties;
}

function TopBar({
  ws,
  roleLabel,
  avatarClass,
  places,
  applications,
}: {
  ws: Workspace;
  roleLabel: string;
  avatarClass: string;
  places: PalettePlace[];
  applications: PaletteApplication[];
}) {
  const unread = ws.unreadNotifications;
  const [open, setOpen] = useState(false);
  const search = useRef<HTMLButtonElement>(null);
  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const close = () => {
    setOpen(false);
    search.current?.focus();
  };
  return (
    <header className="topbar">
      <Link to={`/w/${ws.handle}`} className="logo">
        <img src="/brand/opengrants-logo-black.png" alt="OpenGrants" />
        <span className="suffix">GMS</span>
      </Link>
      <WorkspaceMenu currentHandle={ws.handle}>
        {ws.name} <span className="role">{roleLabel}</span>
      </WorkspaceMenu>
      <button ref={search} type="button" className="search" aria-expanded={open} aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" onClick={() => setOpen(true)}>
        <Search className="ic" aria-hidden="true" />
        <span>{t("shells.searchHint")}</span>
        <kbd className="kbd">{mac ? "⌘K" : "Ctrl K"}</kbd>
      </button>
      <CommandPalette open={open} places={places} applications={applications} onClose={close} />
      <div className="row" style={{ marginLeft: "auto", gap: "4px" }}>
        <Link to="/notifications" className="iconbtn" aria-label={unread > 0 ? t("shells.notificationsUnread", { unread }) : t("shells.notifications")}>
          <Bell className="ic ic-md" aria-hidden="true" />
          {unread > 0 && <span className="dot"></span>}
        </Link>
        <Link to="/account/agents" className={avatarClass}>
          <span aria-hidden="true">{ws.member.initials}</span>
          <span className="sr">{t("shells.account", { name: ws.member.name })}</span>
        </Link>
      </div>
    </header>
  );
}

function RailList({ ws, items, active }: { ws: Workspace; items: RailItem[]; active: string }) {
  let previous = "";
  return (
    <ul>
      {items.map((item) => {
        const { label, icon: Icon, path, count, group } = item;
        const on = label === active;
        const heading = group && group !== previous ? group : "";
        if (group) previous = group;
        return (
          <li key={label}>
            {heading && <div className="sect">{t(RAIL_GROUP[heading])}</div>}
            <Link to={`/w/${ws.handle}${path}`} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}>
              <Icon className="ic" aria-hidden="true" />
              {railText(item)}
              {count ? <span className={label === "Approvals" ? "count wait" : "count"}>{count}</span> : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function funderRail(ws: Workspace, panelPath: string | null): RailItem[] {
  // Labels are English identity keys (role hiding and the current item compare them).
  // railLabel() is what the person reads, in their language. The API still decides access.
  const hidden = hiddenFunderRailItems(ws.member.role ?? "admin");
  const items: RailItem[] = [
    { label: "Dashboard", textKey: "shells.rail.today", icon: LayoutDashboard, path: "", group: "daily" },
    { label: "Applications", icon: Inbox, path: "/applications", group: "daily" },
    { label: "Reviews", icon: ClipboardCheck, path: "/reviews/assign", group: "daily" },
  ];
  // Shown only when a competition is open and a stage asks for a decision.
  if (panelPath) items.push({ label: "Panel & decisions", icon: Gavel, path: panelPath, group: "daily" });
  items.push(
    { label: "Approvals", icon: Bot, path: "/approvals", count: ws.pendingApprovals, group: "daily" },
    { label: "Programs", icon: Briefcase, path: "/programs", group: "plan" },
    { label: "Opportunities", icon: Layers, path: "/opportunities", group: "plan" },
    { label: "Awards", icon: Award, path: "/awards", group: "plan" },
    { label: "Reporting", icon: FileText, path: "/reporting", group: "plan" },
    { label: "Grantees", icon: Users, path: "/grantees", group: "people" },
    { label: "Payments", icon: Banknote, path: "/payments/due", group: "people" },
    { label: "Analytics", icon: ChartColumn, path: "/analytics", group: "people" },
    { label: "Communications", icon: Mail, path: "/communications", group: "people" },
    { label: "Settings", icon: Settings, path: "/settings", group: "people" },
  );
  return items.filter((item) => !hidden.has(item.label));
}

const ROLE_NOTICE: Record<string, { title: Key<"shared">; body: Key<"shared"> }> = {
  viewer: { title: "shells.role.viewer.title", body: "shells.role.viewer.body" },
  finance: { title: "shells.role.finance.title", body: "shells.role.finance.body" },
  consultant: { title: "shells.role.consultant.title", body: "shells.role.consultant.body" },
};

/** A persistent note for an applicant role that cannot change everything it can open. */
export function ApplicantRoleNotice({ padding }: { padding: string }) {
  const role = useWorkspace("applicant").member.role;
  const copy = role ? ROLE_NOTICE[role] : undefined;
  if (!copy) return null;
  return (
    <div style={{ padding }}>
      <Notice tone="info" title={t(copy.title)}>
        {t(copy.body)}
      </Notice>
    </div>
  );
}

export const APPLICANT_RAIL: RailItem[] = [
  { label: "Dashboard", icon: LayoutDashboard, path: "" },
  { label: "Organization", icon: Building, path: "/organization" },
  { label: "Find funding", icon: Search, path: "/find" },
  { label: "Applications", icon: FileText, path: "/applications" },
  { label: "Awarded funding", icon: Award, path: "/grants" },
  { label: "Funding summary", icon: ChartColumn, path: "/summary" },
  { label: "Reports", icon: ClipboardCheck, path: "/reports" },
  { label: "Answer library", icon: BookOpen, path: "/library" },
  { label: "Funders", icon: Landmark, path: "/funders" },
  { label: "Team & access", icon: Users, path: "/team" },
  { label: "Settings", icon: Settings, path: "/settings" },
];

/** Bottom tabs shown at phone width in the applicant workspace. */
export const APPLICANT_TABS: Array<RailItem & { rail: string[] }> = [
  { label: "Home", icon: House, path: "", rail: ["Dashboard"] },
  { label: "Apply", icon: FileText, path: "/applications", rail: ["Applications", "Find funding"] },
  { label: "Awards", icon: Award, path: "/grants", rail: ["Awarded funding"] },
  { label: "Reports", icon: ClipboardCheck, path: "/reports", rail: ["Reports"] },
  { label: "Org", icon: Building, path: "/organization", rail: ["Organization"] },
];

export function FunderShell({ active, overlay, firstRun = false, children }: ShellProps & { firstRun?: boolean }) {
  const base = useWorkspace("funder");
  // A first-run workspace has nothing waiting on anyone yet.
  const ws = firstRun ? { ...base, unreadNotifications: 0, pendingApprovals: 0 } : base;
  const competitions = useApiQuery((api) => api.listCompetitions(), [ws.id]);
  const panelPath = competitions.status === "ready" ? panelDecisionsPath(competitions.data) : null;
  const rail = funderRail(ws, panelPath);
  const canSeeApps = rail.some((item) => item.label === "Applications");
  const recent = useApiQuery(
    (api) => (canSeeApps ? api.listApplications({ pageSize: 5 }) : Promise.resolve({ items: [], total: 0, counts: {} })),
    [ws.id, canSeeApps],
  );
  const applications: PaletteApplication[] =
    recent.status === "ready" ? recent.data.items.slice(0, 5).map((app) => ({ id: app.id, title: app.title, to: `/w/${ws.handle}/applications/${app.id}` })) : [];
  return (
    <div className="gms gms-funder gms-frame" style={tenantStyle(ws)}>
      <TopBar ws={ws} roleLabel={t("shells.funder")} avatarClass="av" places={placesOf(ws, rail)} applications={applications} />
      <div className="shell">
        <nav className="rail" aria-label={t("shells.funderWorkspace")}>
          <div className="rail-tenant">
            <div className="name">{ws.name}</div>
            <div className="sub">{ws.sub}</div>
          </div>
          <FundSwitcher />
          <RailList ws={ws} items={rail} active={active} />
          <div className="rail-foot">
            {ws.member.name} · {ws.member.title}
          </div>
        </nav>
        {children}
      </div>
      {overlay}
    </div>
  );
}

function placesOf(ws: Workspace, items: RailItem[]): PalettePlace[] {
  return items.map((item) => ({ id: item.label, label: railText(item), to: `/w/${ws.handle}${item.path}` }));
}

export function ApplicantShell({ active, overlay, children }: ShellProps) {
  const ws = useWorkspace("applicant");
  const recent = useApplicantQuery((api) => api.applications(), [ws.id]);
  const applications: PaletteApplication[] =
    recent.status === "ready" ? recent.data.slice(0, 5).map((app) => ({ id: app.id, title: app.title, to: `/w/${ws.handle}/applications/${app.id}` })) : [];
  return (
    <div className="gms gms-applicant gms-frame" style={tenantStyle(ws)}>
      <TopBar ws={ws} roleLabel={t("shells.applicant")} avatarClass="av av-t" places={placesOf(ws, APPLICANT_RAIL)} applications={applications} />
      <div className="shell">
        <nav className="rail" aria-label={t("shells.applicantWorkspace")}>
          <div className="rail-brand">
            <img src="/brand/opengrants-icon-color.png" alt="" style={{ width: "24px", height: "24px" }} />
            <div>
              <div className="name">{ws.name}</div>
              <div className="small muted">{ws.sub}</div>
            </div>
          </div>
          <RailList ws={ws} items={APPLICANT_RAIL} active={active} />
          <div className="rail-foot">
            {ws.member.name} · {ws.member.title}
          </div>
        </nav>
        <div style={{ flex: "1 1 560px", minWidth: 0, display: "flex", flexDirection: "column" }}>
          <ApplicantRoleNotice padding="28px 40px 0" />
          {children}
        </div>
      </div>
      <nav className="phone-tabs gms-phone-only" aria-label={t("shells.primary")}>
        {APPLICANT_TABS.map(({ label, icon: Icon, path, rail }) => {
          const on = rail.includes(active);
          return (
            <Link key={label} to={`/w/${ws.handle}${path}`} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}>
              <Icon className="ic ic-md" aria-hidden="true" />
              {railLabel(label)}
            </Link>
          );
        })}
      </nav>
      {overlay}
    </div>
  );
}
