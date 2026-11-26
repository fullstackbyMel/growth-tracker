import { NavLink, Outlet } from "react-router-dom";
import {
  LayoutDashboard,
  FolderKanban,
  CalendarCheck,
  History,
  Trophy,
  Settings,
  Sprout,
} from "lucide-react";
import "./Layout.css";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/projects", label: "Projects", icon: FolderKanban },
  { to: "/today", label: "Today", icon: CalendarCheck },
  { to: "/history", label: "History", icon: History },
  { to: "/achievements", label: "Achievements", icon: Trophy },
  { to: "/settings", label: "Settings", icon: Settings },
];

function Layout() {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <Sprout className="brand-icon" size={24} />
          <span>Growth Tracker</span>
        </div>

        <nav className="nav" aria-label="Main navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === "/"} className="nav-link">
              <Icon size={20} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>

      <main className="content">
        {/* The current page renders here */}
        <Outlet />
      </main>
    </div>
  );
}

export default Layout;