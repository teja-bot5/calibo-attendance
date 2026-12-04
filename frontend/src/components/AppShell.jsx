import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Bell, KeyRound, LogOut, Menu, X } from "lucide-react";
import { useAuth } from "../lib/auth";
import { api } from "../lib/api";
import { timeAgo } from "../lib/dates";
import { Avatar, cx } from "./ui";

// One nav per role (BRD section 11). Items marked soon: true are placeholders for Teja to build.
export const NAV = {
  ADMIN: [
    { to: "/admin", label: "Dashboard", end: true },
    { to: "/admin/attendance", label: "Attendance" },
    { to: "/admin/leaves", label: "Leaves" },
    { to: "/admin/batches", label: "Batches" },
    { to: "/admin/people", label: "People" },
    { to: "/admin/reports", label: "Reports" },
    { to: "/admin/settings", label: "Settings" },
  ],
  TRAINER: [
    { to: "/trainer", label: "Mark attendance", end: true },
    { to: "/trainer/leaves", label: "Leave requests" },
    { to: "/trainer/batches", label: "My batches" },
    { to: "/trainer/reports", label: "Reports" },
  ],
  LEARNER: [
    { to: "/learner", label: "Home", end: true },
    { to: "/learner/attendance", label: "My attendance" },
    { to: "/learner/leaves", label: "My leaves" },
  ],
};

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5 shrink-0" aria-label="Home">
      <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
        <rect width="32" height="32" rx="9" fill="#1f1f1f" />
        <path d="M9 16.5l4.5 4.5L23 11.5" fill="none" stroke="#ffc412" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="font-display text-[19px] leading-none">
        Calibo <span className="text-ink-soft">Attendance</span>
      </span>
    </Link>
  );
}

function Notifications() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const ref = useRef(null);
  const navigate = useNavigate();
  const unread = items.filter((n) => !n.is_read).length;

  const load = () => api("/api/notifications").then(setItems).catch(() => {});
  useEffect(() => {
    load();
    const t = setInterval(load, 60_000); // light polling; good enough for an academy
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && unread) {
      await api("/api/notifications/read-all", { method: "POST" }).catch(() => {});
      setTimeout(() => setItems((xs) => xs.map((n) => ({ ...n, is_read: true }))), 1500);
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button onClick={toggle} className="relative rounded-full p-2.5 hover:bg-muted" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}>
        <Bell className="size-[18px]" />
        {unread > 0 && <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-accent ring-2 ring-white" />}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-[min(360px,calc(100vw-24px))] card z-40 overflow-hidden">
          <p className="px-4 py-3 border-b border-line label text-ink-soft">Notifications</p>
          <div className="max-h-96 overflow-auto">
            {items.length === 0 && <p className="px-4 py-8 text-center text-ink-soft">You're all caught up.</p>}
            {items.map((n) => (
              <button
                key={n.id}
                onClick={() => { setOpen(false); if (n.link) navigate(n.link); }}
                className="flex w-full gap-3 px-4 py-3 text-left hover:bg-muted border-b border-line last:border-0"
              >
                <span className={cx("mt-1.5 size-2 shrink-0 rounded-full", n.is_read ? "bg-transparent" : "bg-accent")} />
                <span className="min-w-0">
                  <span className="block">{n.title}</span>
                  <span className="block label-sm text-ink-soft truncate">{n.body}</span>
                  <span className="block label-sm text-quiet mt-0.5">{timeAgo(n.created_at)}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(!open)} className="flex items-center gap-2 rounded-full p-1 pr-1 sm:pr-3 hover:bg-muted" aria-label="Account menu">
        <Avatar name={user.full_name} size="sm" />
        <span className="hidden sm:block text-left leading-tight">
          <span className="block">{user.full_name.split(" ")[0]}</span>
          <span className="block label-sm text-ink-soft capitalize">{user.role.toLowerCase()}</span>
        </span>
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-56 card z-40 py-1">
          <p className="px-4 py-2 label-sm text-ink-soft truncate">{user.email}</p>
          <Link to="/account/password" onClick={() => setOpen(false)} className="flex items-center gap-2 px-4 py-2.5 hover:bg-muted">
            <KeyRound className="size-4" /> Change password
          </Link>
          <button onClick={logout} className="flex w-full items-center gap-2 px-4 py-2.5 hover:bg-muted text-left">
            <LogOut className="size-4" /> Log out
          </button>
        </div>
      )}
    </div>
  );
}

export default function AppShell() {
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setMobileOpen(false), [location.pathname]);
  const items = NAV[user.role];

  const link = ({ isActive }) =>
    cx("relative px-3 py-2 rounded-full transition", isActive ? "text-ink bg-muted" : "text-ink-soft hover:text-ink");

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="sticky top-0 z-30 h-[62px] border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-full max-w-[1200px] items-center gap-6 px-4 sm:px-6">
          <Logo />
          <nav className="hidden lg:flex items-center gap-1" aria-label="Main">
            {items.map((i) => <NavLink key={i.to} to={i.to} end={i.end} className={link}>{i.label}</NavLink>)}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <Notifications />
            <UserMenu />
            <button className="lg:hidden rounded-full p-2.5 hover:bg-muted" onClick={() => setMobileOpen(!mobileOpen)} aria-label="Menu">
              {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>
        {mobileOpen && (
          <nav className="lg:hidden border-b border-line bg-white px-4 pb-4 pt-2 flex flex-col gap-1" aria-label="Main">
            {items.map((i) => <NavLink key={i.to} to={i.to} end={i.end} className={link}>{i.label}</NavLink>)}
          </nav>
        )}
      </header>
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 sm:px-6 py-8 sm:py-12">
        <Outlet />
      </main>
    </div>
  );
}
