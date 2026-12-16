/*
INSPECTOR APP FRAME: the same frame around every inspector screen.
Phones and tablets: a white top bar (logo, notifications, profile menu) and a
bottom tab bar with the five places an inspector goes. Computers (1024 px and
wider): a dark sidebar on the left with the same five places and the share
button for the booking page; the menus sit at the top right of the page.
Styles: .n-shell and friends in src/styles/nidel.css.
*/
import React, { useEffect, useState } from "react";
import {
  CalendarDays,
  Inbox,
  LayoutGrid,
  Link2,
  Settings,
  UserRound,
} from "lucide-react";
import Brand from "../accounts/Brand.jsx";
import TopMenus from "../top-menus/TopMenus.jsx";
import { initials } from "./workspace-model.js";

export const INSPECTOR_TABS = [
  { key: "home", label: "Home", icon: LayoutGrid },
  { key: "requests", label: "Requests", icon: Inbox },
  { key: "calendar", label: "Calendar", icon: CalendarDays },
  { key: "profile", label: "Booking page", short: "Profile", icon: UserRound },
  { key: "account", label: "Account", icon: Settings },
];

// Web address of each place (preview addresses for the design previews).
export function inspectorPath(key, preview = false) {
  const base = preview ? "/dev/inspector-" : "/inspector/";
  if (key === "home")
    return preview ? "/dev/inspector-dashboard" : "/dashboard/inspector";
  if (key === "account") return base + "settings";
  if (key === "profile") return base + "booking-page";
  return base + key;
}

// True on computers (the rail layout), so the menus render in one place only.
export function useWide(query = "(min-width: 1024px)") {
  const [wide, setWide] = useState(
    () => typeof matchMedia !== "undefined" && matchMedia(query).matches,
  );
  useEffect(() => {
    const m = matchMedia(query);
    const change = () => setWide(m.matches);
    m.addEventListener("change", change);
    return () => m.removeEventListener("change", change);
  }, [query]);
  return wide;
}

export default function InspectorShell({
  user,
  name,
  active,
  go,
  preview = false,
  onLogout,
  counts = {},
  onShare,
  children,
}) {
  const wide = useWide();
  const avatar = (
    <span className="n-avatar">{initials(name || user.name)}</span>
  );
  const menus = (
    <TopMenus
      user={user}
      name={name}
      role="inspector"
      preview={preview}
      onLogout={onLogout}
      avatar={avatar}
    />
  );
  const link = (tab, className) => {
    const Icon = tab.icon;
    const count = counts[tab.key] || 0;
    const href = inspectorPath(tab.key, preview);
    return (
      <a
        key={tab.key}
        href={href}
        className={className}
        aria-current={active === tab.key ? "page" : undefined}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          go(href);
        }}
      >
        {className === "n-tab" ? (
          <>
            <span className="n-tab-icon">
              <Icon size={21} strokeWidth={2} aria-hidden="true" />
            </span>
            <span>{tab.short || tab.label}</span>
            {count > 0 && (
              <span className="n-dot" aria-label={`${count} new`}>
                {count}
              </span>
            )}
          </>
        ) : (
          <>
            <Icon size={20} strokeWidth={2} aria-hidden="true" />
            <span>{tab.label}</span>
            {count > 0 && (
              <span className="n-dot" aria-label={`${count} new`}>
                {count}
              </span>
            )}
          </>
        )}
      </a>
    );
  };
  return (
    <div className="n-shell">
      <aside className="n-rail" aria-label="Inspector menu">
        <Brand href={inspectorPath("home", preview)} />
        <nav aria-label="Main">
          {INSPECTOR_TABS.map((t) => link(t, "n-rail-link"))}
        </nav>
        <div className="n-rail-foot">
          {onShare && (
            <button type="button" className="n-btn is-block" onClick={onShare}>
              <Link2 size={18} aria-hidden="true" /> Share booking page
            </button>
          )}
        </div>
      </aside>
      <header className="n-topbar">
        <Brand href={inspectorPath("home", preview)} size={22} />
        <div className="n-topbar-actions">{!wide && menus}</div>
      </header>
      <div className="n-body">
        {wide && <div className="n-desk-menus">{menus}</div>}
        {preview && (
          <p className="n-preview-note" role="note">
            Design preview with sample data. Nothing is saved or sent.
          </p>
        )}
        {children}
      </div>
      <nav className="n-tabbar" aria-label="Main">
        {INSPECTOR_TABS.map((t) => link(t, "n-tab"))}
      </nav>
    </div>
  );
}
