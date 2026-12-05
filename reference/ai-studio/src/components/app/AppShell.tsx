import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Home,
  KeyRound,
  Layers,
  LogOut,
  MessageSquarePlus,
  MoreHorizontal,
  Settings,
  SlidersHorizontal,
  UserCheck,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth, UserRole } from '../../lib/authContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import { useToast } from '../../lib/toastContext.tsx';
import { formatIstDateTime } from '../../shared/date.ts';

interface NavItem {
  to: string;
  label: string;
  shortLabel?: string;
  icon: React.ReactNode;
  badge?: number;
  matchPrefix?: string[];
}

interface NotificationRow {
  id: number;
  kind: string;
  title: string;
  body: string;
  link: string;
  is_read: number;
  created_at: string;
}

export function AppShell({
  title,
  subtitle,
  primaryAction,
  children,
  stickyBottomAction,
}: {
  title: string;
  subtitle?: string;
  primaryAction?: React.ReactNode;
  children: React.ReactNode;
  stickyBottomAction?: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 768 && window.innerWidth < 1024;
    }
    return false;
  });
  const [notifOpen, setNotifOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [sendingFeedback, setSendingFeedback] = useState(false);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [badges, setBadges] = useState<{ leaves: number; requests: number }>({ leaves: 0, requests: 0 });

  const notifRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    setMoreOpen(false);
    setNotifOpen(false);
    setAccountOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) setAccountOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setAccountOpen(false);
        setMoreOpen(false);
        setFeedbackOpen(false);
      }
    };
    window.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  const loadNotifications = async () => {
    try {
      const data = await apiFetch<{ notifications: NotificationRow[]; unreadCount: number }>('/api/common/notifications');
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    if (!user) return;
    void loadNotifications();
    if (user.role === 'ADMIN') {
      apiFetch<{ stats: { pendingLeavesCount: number; pendingRequestsCount: number } }>('/api/admin/dashboard')
        .then((d) => setBadges({ leaves: d.stats.pendingLeavesCount, requests: d.stats.pendingRequestsCount }))
        .catch(() => {});
    } else if (user.role === 'TRAINER') {
      apiFetch<{ stats: { pendingLeavesCount: number } }>('/api/trainer/dashboard')
        .then((d) => setBadges({ leaves: d.stats.pendingLeavesCount, requests: 0 }))
        .catch(() => {});
    }
  }, [user, location.pathname]);

  const role: UserRole = user?.role || 'LEARNER';

  const navByRole: Record<UserRole, NavItem[]> = {
    ADMIN: [
      { to: '/admin', label: 'Dashboard', icon: <Home className="w-[18px] h-[18px]" strokeWidth={1.6} /> },
      { to: '/admin/attendance', label: 'Attendance', icon: <CheckSquare className="w-[18px] h-[18px]" strokeWidth={1.6} /> },
      { to: '/admin/leaves', label: 'Leaves', icon: <FileText className="w-[18px] h-[18px]" strokeWidth={1.6} />, badge: badges.leaves },
      {
        to: '/admin/batches',
        label: 'Batches',
        icon: <Layers className="w-[18px] h-[18px]" strokeWidth={1.6} />,
        matchPrefix: ['/admin/batches', '/admin/assignments'],
      },
      { to: '/admin/trainers', label: 'Trainers', icon: <UserCheck className="w-[18px] h-[18px]" strokeWidth={1.6} /> },
      { to: '/admin/learners', label: 'Learners', icon: <GraduationCap className="w-[18px] h-[18px]" strokeWidth={1.6} /> },
      {
        to: '/admin/reports/monthly',
        label: 'Reports',
        icon: <FileSpreadsheet className="w-[18px] h-[18px]" strokeWidth={1.6} />,
        matchPrefix: ['/admin/reports'],
      },
      { to: '/admin/holidays', label: 'Holidays', icon: <Calendar className="w-[18px] h-[18px]" strokeWidth={1.6} /> },
      { to: '/admin/settings', label: 'Settings', icon: <Settings className="w-[18px] h-[18px]" strokeWidth={1.6} /> },
      { to: '/admin/requests', label: 'Requests', icon: <SlidersHorizontal className="w-[18px] h-[18px]" strokeWidth={1.6} />, badge: badges.requests },
    ],
    TRAINER: [
      { to: '/trainer', label: 'Dashboard', icon: <Home className="w-[18px] h-[18px]" strokeWidth={1.6} /> },
      { to: '/trainer/mark', label: 'Mark Attendance', shortLabel: 'Mark', icon: <CheckSquare className="w-[18px] h-[18px]" strokeWidth={1.6} /> },
      { to: '/trainer/history', label: 'Attendance History', icon: <ClipboardList className="w-[18px] h-[18px]" strokeWidth={1.6} /> },
      { to: '/trainer/leaves', label: 'Leave Requests', shortLabel: 'Leaves', icon: <FileText className="w-[18px] h-[18px]" strokeWidth={1.6} />, badge: badges.leaves },
      { to: '/trainer/batches', label: 'My Batches', shortLabel: 'Batches', icon: <Users className="w-[18px] h-[18px]" strokeWidth={1.6} /> },
      { to: '/trainer/reports', label: 'Reports', icon: <FileSpreadsheet className="w-[18px] h-[18px]" strokeWidth={1.6} /> },
    ],
    LEARNER: [
      { to: '/learner', label: 'Dashboard', shortLabel: 'Home', icon: <Home className="w-[18px] h-[18px]" strokeWidth={1.6} /> },
      { to: '/learner/attendance', label: 'My Attendance', icon: <ClipboardList className="w-[18px] h-[18px]" strokeWidth={1.6} /> },
      { to: '/learner/calendar', label: 'Calendar', shortLabel: 'Calendar', icon: <Calendar className="w-[18px] h-[18px]" strokeWidth={1.6} /> },
      { to: '/learner/leaves', label: 'My Leaves', shortLabel: 'Leaves', icon: <FileText className="w-[18px] h-[18px]" strokeWidth={1.6} /> },
    ],
  };

  const navItems = navByRole[role];

  const isNavActive = (item: NavItem) => {
    if (item.to === '/admin' || item.to === '/trainer' || item.to === '/learner') {
      return location.pathname === item.to;
    }
    if (item.matchPrefix) {
      return item.matchPrefix.some((p) => location.pathname.startsWith(p));
    }
    return location.pathname === item.to || location.pathname.startsWith(item.to + '/');
  };

  const phoneTabs: NavItem[] =
    role === 'ADMIN'
      ? [
          navItems[0],
          navItems[1],
          navItems[2],
          { to: '#more', label: 'More', shortLabel: 'More', icon: <MoreHorizontal className="w-[18px] h-[18px]" strokeWidth={1.6} /> },
        ]
      : role === 'TRAINER'
      ? [navItems[0], navItems[1], navItems[3], navItems[4]]
      : [navItems[0], navItems[2], navItems[3], { to: '/account', label: 'Profile', shortLabel: 'Profile', icon: <Users className="w-[18px] h-[18px]" strokeWidth={1.6} /> }];

  const handleOpenNotif = async (n: NotificationRow) => {
    if (!n.is_read) {
      await apiFetch(`/api/common/notifications/${n.id}/read`, { method: 'POST' });
      void loadNotifications();
    }
    setNotifOpen(false);
    navigate(n.link);
  };

  const handleMarkAllRead = async () => {
    await apiFetch('/api/common/notifications/read-all', { method: 'POST' });
    void loadNotifications();
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (feedbackMsg.trim().length < 3) return;
    setSendingFeedback(true);
    try {
      await apiFetch('/api/common/feedback', {
        method: 'POST',
        json: { pagePath: location.pathname, message: feedbackMsg },
      });
      setFeedbackMsg('');
      setFeedbackOpen(false);
      showToast('Feedback sent. Thank you.');
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSendingFeedback(false);
    }
  };

  const initials = (user?.name || 'C')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="min-h-screen flex bg-[var(--paper)] text-[var(--ink)]">
      {/* Desktop / Tablet left rail */}
      <aside
        className={`hidden md:flex flex-col shrink-0 border-r border-[var(--rule)] bg-[var(--sheet)] transition-all duration-150 no-print ${
          collapsed ? 'w-[64px]' : 'w-[232px]'
        }`}
      >
        <div className="h-[56px] px-4 flex items-center justify-between border-b border-[var(--rule)]">
          {!collapsed && (
            <Link to={`/${role.toLowerCase()}`} className="flex items-center gap-2 font-medium text-[16px] tracking-tight text-[var(--ink)] whitespace-nowrap">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent)] border border-[var(--ink)]" />
              <span>Calibo</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--tint)] text-[var(--ink-2)] cursor-pointer mx-auto md:mx-0"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 py-3 px-2.5 space-y-1 overflow-y-auto" aria-label="Primary navigation">
          {navItems.map((item) => {
            const active = isNavActive(item);
            return (
              <Link
                key={item.to}
                to={item.to}
                title={collapsed ? item.label : undefined}
                className={`flex items-center justify-between gap-2.5 px-3 min-h-[40px] rounded-[6px] text-[14px] transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--tint)] text-[var(--ink)] font-medium'
                    : 'text-[var(--ink-2)] hover:bg-[var(--paper)] hover:text-[var(--ink)]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="shrink-0">{item.icon}</span>
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && item.badge !== undefined && item.badge > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[12px] font-code bg-[var(--accent-soft)] text-[var(--ink)] border border-[var(--rule)]">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-2.5 border-t border-[var(--rule)]">
          <button
            type="button"
            onClick={() => setFeedbackOpen(true)}
            title={collapsed ? 'Send feedback' : undefined}
            className="w-full flex items-center gap-2.5 px-3 min-h-[38px] rounded-[6px] text-[13px] text-[var(--ink-2)] hover:bg-[var(--paper)] hover:text-[var(--ink)] cursor-pointer"
          >
            <MessageSquarePlus className="w-4 h-4 shrink-0" strokeWidth={1.6} />
            {!collapsed && <span>Send feedback</span>}
          </button>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Offline bar */}
        {!isOnline && (
          <div className="bg-[var(--ink)] text-white px-4 py-2 text-[13px] flex items-center justify-center gap-2 no-print">
            <WifiOff className="w-4 h-4 text-[var(--accent)]" />
            <span>No connection. Your marks stay on screen; tap Submit again when back online.</span>
          </div>
        )}

        {/* Top Bar (56px) */}
        <header className="h-[56px] px-4 md:px-8 border-b border-[var(--rule)] bg-[var(--paper)] flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <Link to={`/${role.toLowerCase()}`} className="md:hidden flex items-center gap-1.5 font-medium text-[15px] text-[var(--ink)] shrink-0">
              <span className="w-2 h-2 rounded-full bg-[var(--accent)] border border-[var(--ink)]" />
              <span>Calibo</span>
            </Link>
            <span className="text-[14px] text-[var(--ink-2)] truncate hidden sm:inline">{title}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Notifications bell */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  void loadNotifications();
                }}
                aria-label="Notifications"
                className="relative min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center hover:bg-[var(--tint)] text-[var(--ink-2)] cursor-pointer"
              >
                <Bell className="w-[18px] h-[18px]" strokeWidth={1.6} />
                {unreadCount > 0 && (
                  <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[var(--accent)] border border-[var(--ink)]" />
                )}
              </button>

              {notifOpen && (
                <div
                  role="dialog"
                  aria-label="Notifications list"
                  className="absolute right-0 top-full mt-2 w-[320px] sm:w-[360px] rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] overflow-hidden z-50"
                  style={{ boxShadow: 'var(--shadow-float)' }}
                >
                  <div className="px-4 py-3 border-b border-[var(--rule)] flex items-center justify-between">
                    <span className="text-[14px] font-medium">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-[13px] text-[var(--ink-2)] hover:text-[var(--ink)] underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-[360px] overflow-y-auto divide-y divide-[var(--rule)]">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-8 text-center text-[13px] text-[var(--ink-2)]">No notifications yet.</p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleOpenNotif(n)}
                          className={`w-full text-left px-4 py-3 hover:bg-[var(--paper)] transition-colors cursor-pointer ${
                            n.is_read ? 'opacity-75' : 'bg-[var(--accent-soft)]/35'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[14px] font-medium text-[var(--ink)]">{n.title}</span>
                            {!n.is_read && <span className="w-2 h-2 rounded-full bg-[var(--accent)] border border-[var(--ink)] mt-1.5 shrink-0" />}
                          </div>
                          <p className="text-[13px] text-[var(--ink-2)] mt-0.5">{n.body}</p>
                          <p className="text-[12px] text-[var(--ink-3)] mt-1 font-code">{formatIstDateTime(n.created_at)}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Account menu */}
            <div ref={accountRef} className="relative">
              <button
                type="button"
                onClick={() => setAccountOpen((v) => !v)}
                aria-label="Account menu"
                className="flex items-center gap-2 rounded-full pl-1.5 pr-3 py-1 min-h-[40px] hover:bg-[var(--tint)] cursor-pointer"
              >
                <span className="w-7 h-7 rounded-full bg-[var(--ink)] text-white text-[12px] font-medium flex items-center justify-center">
                  {initials}
                </span>
                <span className="hidden sm:inline text-[14px] text-[var(--ink)] max-w-[140px] truncate">{user?.name}</span>
              </button>

              {accountOpen && (
                <div
                  className="absolute right-0 top-full mt-2 w-56 rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] py-1.5 z-50"
                  style={{ boxShadow: 'var(--shadow-float)' }}
                >
                  <div className="px-3.5 py-2 border-b border-[var(--rule)]">
                    <p className="text-[14px] font-medium truncate">{user?.name}</p>
                    <p className="text-[12px] text-[var(--ink-3)] truncate">
                      {user?.code} · {role.toLowerCase()}
                    </p>
                  </div>
                  <Link
                    to="/account"
                    className="flex items-center gap-2.5 px-3.5 py-2.5 text-[14px] text-[var(--ink)] hover:bg-[var(--paper)]"
                  >
                    <Users className="w-4 h-4 text-[var(--ink-2)]" />
                    <span>My profile</span>
                  </Link>
                  <Link
                    to="/account/password"
                    className="flex items-center gap-2.5 px-3.5 py-2.5 text-[14px] text-[var(--ink)] hover:bg-[var(--paper)]"
                  >
                    <KeyRound className="w-4 h-4 text-[var(--ink-2)]" />
                    <span>Change password</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setFeedbackOpen(true)}
                    className="w-full md:hidden flex items-center gap-2.5 px-3.5 py-2.5 text-[14px] text-[var(--ink)] hover:bg-[var(--paper)] text-left"
                  >
                    <MessageSquarePlus className="w-4 h-4 text-[var(--ink-2)]" />
                    <span>Send feedback</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await logout();
                      navigate('/login');
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-[14px] text-[var(--danger)] hover:bg-[var(--danger-soft)] text-left cursor-pointer border-t border-[var(--rule)] mt-1"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main content container (max-w 1040px left-aligned) */}
        <main className="flex-1 w-full max-w-[1040px] px-4 md:px-8 pt-6 md:pt-12 pb-28 md:pb-16">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 md:mb-10">
            <div>
              <h1 className="text-[28px] leading-[34px] font-[420] tracking-[-0.02em] text-[var(--ink)] text-balance">
                {title}
              </h1>
              {subtitle && <p className="text-[14px] text-[var(--ink-2)] mt-1.5">{subtitle}</p>}
            </div>
            {primaryAction && (
              <div className={stickyBottomAction ? 'hidden md:block shrink-0' : 'shrink-0'}>
                {primaryAction}
              </div>
            )}
          </div>

          {children}
        </main>
      </div>

      {/* Sticky phone primary action above bottom tab bar */}
      {stickyBottomAction && (
        <div className="md:hidden fixed bottom-[64px] left-0 right-0 z-30 px-4 py-2.5 bg-[var(--paper)]/95 border-t border-[var(--rule)] no-print">
          {stickyBottomAction}
        </div>
      )}

      {/* Phone bottom tab bar (4 tabs max) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[64px] bg-[var(--sheet)] border-t border-[var(--rule)] grid grid-cols-4 items-center px-1 no-print"
      >
        {phoneTabs.map((tab) => {
          if (tab.to === '#more') {
            return (
              <button
                key="more"
                type="button"
                onClick={() => setMoreOpen(true)}
                className="flex flex-col items-center justify-center min-h-[48px] text-[var(--ink-2)]"
              >
                {tab.icon}
                <span className="text-[11px] mt-1">{tab.shortLabel || tab.label}</span>
              </button>
            );
          }
          const active = isNavActive(tab);
          return (
            <Link
              key={tab.to}
              to={tab.to}
              className={`relative flex flex-col items-center justify-center min-h-[48px] ${
                active ? 'text-[var(--ink)] font-medium' : 'text-[var(--ink-2)]'
              }`}
            >
              {active && <span className="absolute top-1 w-6 h-0.5 rounded-full bg-[var(--accent)]" />}
              {tab.icon}
              <span className="text-[11px] mt-1 truncate max-w-[72px]">{tab.shortLabel || tab.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Admin More sheet on phone */}
      {moreOpen && role === 'ADMIN' && (
        <div className="md:hidden fixed inset-0 z-50 flex items-end">
          <div onClick={() => setMoreOpen(false)} className="fixed inset-0 bg-black/30" />
          <div className="relative z-10 w-full rounded-t-[12px] bg-[var(--sheet)] border-t border-[var(--rule)] p-4 pb-6 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[15px] font-medium">More admin pages</span>
              <button type="button" onClick={() => setMoreOpen(false)} aria-label="Close menu" className="p-2">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {navItems.slice(3).map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="flex items-center gap-2.5 px-3 py-3 rounded-[6px] border border-[var(--rule)] text-[14px] text-[var(--ink)]"
                >
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </Link>
              ))}
              <Link
                to="/admin/assignments/trainers"
                className="flex items-center gap-2.5 px-3 py-3 rounded-[6px] border border-[var(--rule)] text-[14px] text-[var(--ink)]"
              >
                <UserCheck className="w-4 h-4" />
                <span className="truncate">Trainer assignment</span>
              </Link>
              <Link
                to="/admin/assignments/learners"
                className="flex items-center gap-2.5 px-3 py-3 rounded-[6px] border border-[var(--rule)] text-[14px] text-[var(--ink)]"
              >
                <GraduationCap className="w-4 h-4" />
                <span className="truncate">Learner transfer</span>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Feedback modal */}
      {feedbackOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div onClick={() => setFeedbackOpen(false)} className="fixed inset-0 bg-black/30" />
          <form
            onSubmit={handleFeedbackSubmit}
            className="relative z-10 w-full max-w-md rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-5"
            style={{ boxShadow: 'var(--shadow-float)' }}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[16px] font-medium">Send feedback</h3>
              <button type="button" onClick={() => setFeedbackOpen(false)} className="p-1 text-[var(--ink-2)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[13px] text-[var(--ink-2)] mb-3">
              Spot a wrong number or something slow on this page? Tell the coordinator.
            </p>
            <textarea
              rows={3}
              required
              minLength={3}
              value={feedbackMsg}
              onChange={(e) => setFeedbackMsg(e.target.value)}
              placeholder="Describe what happened..."
              className="w-full rounded-[6px] border border-[var(--rule-strong)] bg-[var(--paper)] px-3 py-2 text-[14px]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFeedbackOpen(false)}
                className="px-4 py-2 rounded-full border border-[var(--rule)] text-[14px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sendingFeedback}
                className="px-5 py-2 rounded-full bg-[var(--ink)] text-white text-[14px] font-medium cursor-pointer"
              >
                {sendingFeedback ? 'Sending…' : 'Send note'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
