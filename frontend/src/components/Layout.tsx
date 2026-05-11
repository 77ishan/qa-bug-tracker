import { NavLink } from "react-router-dom";
import { useState, useEffect } from "react";
import { User } from "../types";

interface Props {
  user: User;
  onLogout: () => void;
  children: React.ReactNode;
}

export default function Layout({ user, onLogout, children }: Props) {
  const [open, setOpen] = useState(false);

  // Close drawer on route change
  useEffect(() => { setOpen(false); }, [children]);

  // Lock body scroll when drawer is open
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  const navLinks = (
    <>
      <NavLink to="/" end onClick={() => setOpen(false)}>📁 Projects</NavLink>
      {user.role === "admin" && (
        <NavLink to="/settings" onClick={() => setOpen(false)}>⚙️ Settings</NavLink>
      )}
    </>
  );

  return (
    <div className="app-shell">
      {/* Mobile top bar */}
      <header className="mobile-topbar">
        <button className="hamburger" onClick={() => setOpen(true)} aria-label="Open menu">
          <span /><span /><span />
        </button>
        <span className="mobile-logo">🐛 QA Tracker</span>
        <NavLink to="/bugs/new" className="mobile-new-btn" aria-label="New bug">＋</NavLink>
      </header>

      {/* Overlay */}
      {open && <div className="drawer-overlay" onClick={() => setOpen(false)} />}

      {/* Sidebar — always visible on desktop, drawer on mobile */}
      <aside className={`sidebar ${open ? "sidebar-open" : ""}`}>
        <div className="sidebar-logo">
          🐛 QA Tracker
          <button className="sidebar-close" onClick={() => setOpen(false)} aria-label="Close">✕</button>
        </div>
        <nav className="sidebar-nav">{navLinks}</nav>
        <div className="sidebar-footer">
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <span className={`role-badge role-badge-${user.role}`}>
              {user.role === "qa" ? "QA" : user.role === "developer" ? "Dev" : "Admin"}
            </span>
            <span className="user-name">{user.name}</span>
          </div>
          <div className="user-role" style={{ color: "var(--text-muted)", fontSize: 11, marginBottom: 10 }}>
            {user.email}
          </div>
          <button onClick={onLogout}>Sign out</button>
        </div>
      </aside>

      <main className="main-content">{children}</main>
    </div>
  );
}
