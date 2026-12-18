import { useEffect, useRef } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  FolderKanban,
  CalendarDays,
  History,
  Trophy,
  Settings,
  Sprout,
} from "lucide-react";
import ErrorBoundary from "./ErrorBoundary";
import "./Layout.css";

// `short` is the label used in the cramped mobile bottom bar.
const NAV_ITEMS = [
  { to: "/", label: "Dashboard", short: "Home", icon: LayoutDashboard },
  { to: "/projects", label: "Projects", short: "Projects", icon: FolderKanban },
  { to: "/calendar", label: "Calendar", short: "Calendar", icon: CalendarDays },
  { to: "/history", label: "History", short: "History", icon: History },
  { to: "/achievements", label: "Achievements", short: "Awards", icon: Trophy },
  { to: "/settings", label: "Settings", short: "Settings", icon: Settings },
];

function titleFor(pathname) {
  const match = NAV_ITEMS.find(({ to }) =>
    to === "/" ? pathname === "/" : pathname.startsWith(to)
  );
  return match ? `${match.label} · Growth Tracker` : "Growth Tracker";
}

function Layout() {
  const { pathname } = useLocation();
  const mainRef = useRef(null);
  const previousPath = useRef(pathname);

  useEffect(() => {
    // Screen readers announce the document title when it changes.
    document.title = titleFor(pathname);

    // After a real navigation, move keyboard focus to the new content.
    // (Comparing with the previous path means the first load is left alone.)
    if (previousPath.current !== pathname) {
      previousPath.current = pathname;
      mainRef.current?.focus({ preventScroll: true });
    }
  }, [pathname]);

  return (
    <div className="app-shell">
      {/* First thing a keyboard user reaches: skip the sidebar. */}
      <a className="skip-link" href="#main">
        Skip to main content
      </a>

      <aside className="sidebar">
        <div className="brand">
          <Sprout className="brand-icon" size={24} aria-hidden="true" />
          <span>Growth Tracker</span>
        </div>

        <nav className="nav" aria-label="Main navigation">
          {NAV_ITEMS.map(({ to, label, short, icon: Icon }) => (
            // `end` makes "/" active only on the exact path, not every page.
            // React Router also adds aria-current="page" to the active link.
            <NavLink key={to} to={to} end={to === "/"} className="nav-link">
              <Icon size={20} aria-hidden="true" />
              <span className="label-full">{label}</span>
              <span className="label-short">{short}</span>
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* tabIndex={-1}: focusable by script, but not part of the Tab order. */}
      <main id="main" className="content" ref={mainRef} tabIndex={-1}>
        {/* The key resets the boundary whenever you navigate somewhere else. */}
        <ErrorBoundary key={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
    </div>
  );
}

export default Layout;