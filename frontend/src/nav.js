// Navigation per role (PRODUCT.md "Screens"). `tab: true` items are the phone's bottom tabs;
// everything else sits under "More" on phone and in the sidebar on desktop.
import {
  CalendarDays,
  CalendarOff,
  ChartColumn,
  ClipboardCheck,
  GraduationCap,
  History,
  House,
  Inbox,
  Layers,
  Presentation,
  SlidersHorizontal,
  UserRound,
  Users,
} from "lucide-react";

export const ROLES = ["admin", "trainer", "learner"];

export const ROLE_LABEL = { admin: "Admin", trainer: "Trainer", learner: "Learner" };

// Groups are separated by space in the sidebar, never by a label.
export const NAV = {
  admin: [
    [
      { path: "", label: "Today", icon: House, tab: true },
      { path: "attendance", label: "Attendance", icon: ClipboardCheck, tab: true },
      { path: "leaves", label: "Leaves", icon: CalendarOff, tab: true },
      { path: "requests", label: "Requests", icon: Inbox },
    ],
    [
      { path: "batches", label: "Batches", icon: Layers },
      { path: "learners", label: "Learners", icon: GraduationCap },
      { path: "trainers", label: "Trainers", icon: Presentation },
    ],
    [
      { path: "reports", label: "Reports", icon: ChartColumn },
      { path: "holidays", label: "Holidays & class days", icon: CalendarDays },
      { path: "rules", label: "Rules", icon: SlidersHorizontal },
    ],
  ],
  trainer: [
    [
      { path: "", label: "Today", icon: House, tab: true },
      { path: "history", label: "History", icon: History, tab: true },
      { path: "leaves", label: "Leaves", icon: CalendarOff, tab: true },
    ],
    [
      { path: "batches", label: "My batches", icon: Users },
      { path: "requests", label: "Edit requests", icon: Inbox },
      { path: "reports", label: "Reports", icon: ChartColumn },
    ],
  ],
  learner: [
    [
      { path: "", label: "Home", icon: House, tab: true },
      { path: "calendar", label: "Calendar", icon: CalendarDays, tab: true },
      { path: "leaves", label: "Leaves", icon: CalendarOff, tab: true },
      { path: "profile", label: "Profile", icon: UserRound, tab: true },
    ],
  ],
};

// Screens reached from another screen, not from the nav. `parent` keeps that nav item active.
const NOTIFICATIONS = { path: "notifications", label: "Notifications", parent: "" };

export const HIDDEN = {
  admin: [NOTIFICATIONS],
  trainer: [
    { path: "roll-call", label: "Roll call", parent: "" },
    NOTIFICATIONS,
  ],
  learner: [NOTIFICATIONS],
};

export const itemsFor = (role) => NAV[role].flat();

export const hrefFor = (role, path) => (path ? `/${role}/${path}` : `/${role}`);

const firstSegment = (role, pathname) => pathname.replace(new RegExp(`^/${role}/?`), "").split("/")[0];

/** The hidden (child) screen a pathname is on, or null. */
export const hiddenItem = (role, pathname) => HIDDEN[role].find((h) => h.path === firstSegment(role, pathname)) || null;

/** The nav item a pathname belongs to (hidden screens resolve to their parent). */
export function activeItem(role, pathname) {
  const hidden = hiddenItem(role, pathname);
  const key = hidden ? hidden.parent : firstSegment(role, pathname);
  return itemsFor(role).find((i) => i.path === key) || null;
}
