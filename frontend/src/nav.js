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
  Settings,
  UserRound,
  Users,
} from "lucide-react";

export const ROLES = ["admin", "trainer", "learner"];

export const ROLE_LABEL = { admin: "Admin", trainer: "Trainer", learner: "Learner" };

export const NAV = {
  learner: [
    { path: "", label: "Overview", icon: LayoutGrid, rail: true, tab: true },
    { path: "calendar", label: "Calendar", icon: Calendar, rail: true, tab: true },
    { path: "leaves", label: "Leave", icon: Leaf, rail: true, tab: true },
    { path: "profile", label: "Profile", icon: UserRound, rail: true, tab: true },
    { path: "notifications", label: "Notifications", parent: "" },
  ],
  trainer: [
    { path: "", label: "Overview", icon: LayoutGrid, rail: true, tab: true },
    { path: "roll-call", label: "Roll call", icon: Calendar, rail: true, tab: true },
    { path: "sessions", label: "Sessions", icon: CalendarClock, rail: true },
    { path: "leaves", label: "Approvals", icon: Check, rail: true, tab: true },
    { path: "reports", label: "Reports", icon: BarChart3, rail: true },
    { path: "profile", label: "Profile", icon: UserRound, rail: true, tab: true },
    { path: "history", label: "History", parent: "roll-call" },
    { path: "batches", label: "My batches", parent: "" },
    { path: "requests", label: "Requests to admin", parent: "profile" },
    { path: "notifications", label: "Notifications", parent: "" },
  ],
  admin: [
    { path: "", label: "Today", icon: LayoutGrid, rail: true, tab: true },
    { path: "batches", label: "Batches", icon: Layers, rail: true },
    { path: "sessions", label: "Sessions", icon: CalendarClock, rail: true },
    { path: "learners", label: "Learners", icon: Users, rail: true },
    { path: "trainers", label: "Trainers", icon: CircleUserRound, rail: true },
    { path: "holidays", label: "Holidays & class days", icon: Calendar, rail: true, tab: true, tabLabel: "Calendar" },
    { path: "attendance", label: "Attendance", icon: ClipboardCheck, rail: true },
    { path: "leaves", label: "Leaves & requests", icon: Leaf, rail: true, tab: true, tabLabel: "Leaves" },
    { path: "requests", label: "Requests", parent: "leaves" },
    { path: "reports", label: "Reports", icon: BarChart3, rail: true },
    { path: "rules", label: "Rules & settings", icon: Settings, rail: true },
    { path: "profile", label: "Profile", icon: UserRound, tab: true },
    { path: "notifications", label: "Notifications", parent: "" },
  ],
};

export const itemsFor = (role) => NAV[role];
export const railFor = (role) => NAV[role].filter((i) => i.rail);
export const tabsFor = (role) => NAV[role].filter((i) => i.tab);

export const hrefFor = (role, path) => (path ? `/${role}/${path}` : `/${role}`);

const firstSegment = (role, pathname) => pathname.replace(new RegExp(`^/${role}/?`), "").split("/")[0];

/** The nav item a pathname belongs to (child screens resolve to their parent). */
export function activeItem(role, pathname) {
  const seg = firstSegment(role, pathname);
  const item = NAV[role].find((i) => i.path === seg);
  if (!item) return null;
  return item.parent !== undefined ? NAV[role].find((i) => i.path === item.parent) : item;
}
