// Navigation per role (DESIGN.md §6).
//   rail: true  → on the desktop rail and the 600–1023 icon rail
//   tab: true   → one of the 4 phone tabs
//   parent      → a screen reached from another one; that item stays active
// Paths stay as they were: notifications already in people's inboxes link to them.
import {
  BarChart3,
  Calendar,
  CalendarClock,
  Check,
  CircleUserRound,
  ClipboardCheck,
  Layers,
  LayoutGrid,
  Leaf,
  Menu,
  Settings,
  UserRound,
  Users,
} from "lucide-react";

export const ROLES = ["admin", "trainer", "learner"];

export const ROLE_LABEL = { admin: "Admin", trainer: "Trainer", learner: "Learner" };

export const NAV = {
  learner: [
    { path: "", label: "Overview", icon: LayoutGrid, rail: true, tab: true },
    { path: "calendar", label: "Calendar", icon: Calendar, rail: true, tab: true, group: "My attendance" },
    { path: "leaves", label: "Leave", icon: Leaf, rail: true, tab: true },
    { path: "profile", label: "Profile", icon: UserRound, rail: true, tab: true, group: "Account" },
    { path: "notifications", label: "Notifications", parent: null },
  ],
  // Trainer phone tabs: Overview, Roll call, Approvals, More (Sessions, Reports, My batches, Profile).
  trainer: [
    { path: "", label: "Overview", icon: LayoutGrid, rail: true, tab: 1 },
    { path: "roll-call", label: "Roll call", icon: Calendar, rail: true, tab: 2, group: "Daily work" },
    { path: "sessions", label: "Sessions", icon: CalendarClock, rail: true },
    { path: "batches", label: "My batches", icon: Users, rail: true },
    { path: "leaves", label: "Approvals", icon: Check, rail: true, tab: 3 },
    { path: "reports", label: "Reports", icon: BarChart3, rail: true },
    { path: "profile", label: "Profile", icon: UserRound, rail: true, group: "Account" },
    { path: "more", label: "More", icon: Menu, tab: 4, more: true },
    { path: "history", label: "History", parent: "roll-call" },
    { path: "requests", label: "Requests to admin", parent: "profile" },
    { path: "notifications", label: "Notifications", parent: null },
  ],
  // Admin rail = the mockup: Today · ACADEMY · DAILY WORK. Phone tabs: Today, Calendar, Leaves, More.
  admin: [
    { path: "", label: "Today", icon: LayoutGrid, rail: true, tab: 1 },
    { path: "batches", label: "Batches", icon: Layers, rail: true, group: "Academy" },
    { path: "learners", label: "Learners", icon: Users, rail: true },
    { path: "trainers", label: "Trainers", icon: CircleUserRound, rail: true },
    { path: "sessions", label: "Sessions", icon: CalendarClock, rail: true },
    { path: "attendance", label: "Attendance", icon: ClipboardCheck, rail: true, group: "Daily work" },
    { path: "leaves", label: "Leaves & requests", icon: Leaf, rail: true, tab: 3, tabLabel: "Leaves" },
    { path: "requests", label: "Requests", parent: "leaves" },
    { path: "reports", label: "Reports", icon: BarChart3, rail: true },
    { path: "holidays", label: "Holidays & class days", icon: Calendar, rail: true, tab: 2, tabLabel: "Calendar" },
    { path: "rules", label: "Rules & settings", icon: Settings, rail: true },
    // Phone only: the 4th tab opens a menu with every admin page; Profile is one row in it.
    { path: "more", label: "More", icon: Menu, tab: 4, more: true },
    { path: "profile", label: "Profile", icon: UserRound, parent: "more" },
    { path: "notifications", label: "Notifications", parent: null },
  ],
};

export const itemsFor = (role) => NAV[role];
export const railFor = (role) => NAV[role].filter((i) => i.rail);
export const tabsFor = (role) => NAV[role].filter((i) => i.tab).sort((a, b) => (a.tab === true ? 0 : a.tab) - (b.tab === true ? 0 : b.tab));
/** Every page of a role, for the phone "More" menu. */
export const menuFor = (role) => NAV[role].filter((i) => i.rail || i.path === "profile");

export const hrefFor = (role, path) => (path ? `/${role}/${path}` : `/${role}`);

const firstSegment = (role, pathname) => pathname.replace(new RegExp(`^/${role}/?`), "").split("/")[0];

/** The nav item a pathname belongs to (child screens resolve to their parent). */
export function activeItem(role, pathname) {
  // /account/password belongs to the person's profile.
  const seg = pathname.startsWith("/account") ? "profile" : firstSegment(role, pathname);
  const item = NAV[role].find((i) => i.path === seg);
  if (!item) return null;
  return item.parent !== undefined ? NAV[role].find((i) => i.path === item.parent) : item;
}
