import { NavLink, Outlet } from "react-router-dom";
import { Activity, LayoutDashboard, ScanLine, Cpu, Bell, UserRound } from "lucide-react";
import { useSystemStatus } from "../hooks/useSystemStatus";

const navItems = [
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { to: "/analyze", label: "MRI Analysis", icon: ScanLine },
  { to: "/model", label: "Model Systems", icon: Cpu },
];

export default function Workspace() {
  const { health, apiError } = useSystemStatus();
  const statusLabel = health
    ? (health.model_loaded ? "MODEL READY" : "MODEL UNAVAILABLE")
    : (apiError ? "API UNAVAILABLE" : "CHECKING API");

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <NavLink className="brand" to="/dashboard" aria-label="NeuroScan AI dashboard">
          <span className="brand-mark"><Activity size={19} /></span>
          <span><b>NEUROSCAN</b><em>// AI</em></span>
        </NavLink>

        <nav className="main-nav" aria-label="Primary navigation">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}>
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className={`sidebar-status ${health?.model_loaded ? "" : "is-offline"}`} aria-live="polite">
          <span className={`status-dot ${health?.model_loaded ? "" : "offline"}`} />
          <div><small>SYSTEM STATUS</small><strong>{statusLabel}</strong></div>
        </div>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <div>
            <p>MEDICAL AI CONSOLE</p>
            <h1>Clinical Imaging Workspace</h1>
          </div>
          <div className="topbar-actions">
            <button className="icon-button" aria-label="Notifications"><Bell size={18} /></button>
            <button className="profile-button" aria-label="Open profile"><UserRound size={18} /></button>
          </div>
        </header>
        <Outlet />
      </main>
    </div>
  );
}
