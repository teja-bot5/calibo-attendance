// Navigation per role (PRODUCT.md "Screens"). `tab: true` items are the phone's bottom tabs;
// everything else sits under "More" on phone and in the sidebar on desktop.
// `empty` is the placeholder sentence until the real screen is built.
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
      { path: "", label: "Today", icon: House, tab: true, live: true,
        empty: "Unmarked batches, waiting leaves and edit requests will appear here each class day." },
      { path: "attendance", label: "Attendance", icon: ClipboardCheck, tab: true,
        empty: "Every batch's register will appear here: by day, by learner, by month, and the audit log." },
      { path: "leaves", label: "Leaves", icon: CalendarOff, tab: true,
        empty: "Leave requests waiting for a decision will appear here." },
      { path: "requests", label: "Requests", icon: Inbox,
        empty: "Trainers' requests to change a closed class day will appear here." },
    ],
    [
      { path: "batches", label: "Batches", icon: Layers,
        empty: "Batches, their trainers and their class days will appear here." },
      { path: "learners", label: "Learners", icon: GraduationCap,
        empty: "Learners and their batches will appear here. You'll be able to add them from a CSV file." },
      { path: "trainers", label: "Trainers", icon: Presentation,
        empty: "Trainers and the batches they take will appear here." },
    ],
    [
      { path: "reports", label: "Reports", icon: ChartColumn,
        empty: "Monthly, daily, individual and batch-wise reports will appear here, ready to export to Excel or CSV." },
      { path: "holidays", label: "Holidays & class days", icon: CalendarDays,
        empty: "Holidays, each batch's class days and any extra class days will appear here." },
      { path: "rules", label: "Rules", icon: SlidersHorizontal,
        empty: "The trainer edit window, the backdated-leave window and the late grace will appear here." },
    ],
  ],
  trainer: [
    [
      { path: "", label: "Today", icon: House, tab: true, live: true,
        empty: "Today's batches will appear here, with roll call one tap away." },
      { path: "history", label: "History", icon: History, tab: true,
        empty: "Roll calls you've submitted will appear here." },
      { path: "leaves", label: "Leaves", icon: CalendarOff, tab: true,
        empty: "Leave requests from your batches will appear here." },
    ],
    [
      { path: "batches", label: "My batches", icon: Users,
        empty: "Your batches and their learners will appear here." },
      { path: "requests", label: "Edit requests", icon: Inbox,
        empty: "Requests you send to change a closed class day will appear here." },
      { path: "reports", label: "Reports", icon: ChartColumn,
        empty: "Reports for your batches will appear here." },
    ],
  ],
  learner: [
    [
      { path: "", label: "Home", icon: House, tab: true, live: true,
        empty: "Today's mark and this month's attendance card will appear here." },
      { path: "calendar", label: "Calendar", icon: CalendarDays, tab: true,
        empty: "Your class days for the month will appear here, each with its mark." },
      { path: "leaves", label: "Leaves", icon: CalendarOff, tab: true,
        empty: "Your leave requests will appear here, with a way to apply for a new one." },
      { path: "profile", label: "Profile", icon: UserRound, tab: true,
        empty: "Your details and your batch will appear here." },
    ],
  ],
};

// Screens reached from another screen, not from the nav. `parent` keeps that nav item active.
const NOTIFICATIONS = { path: "notifications", label: "Notifications", parent: "" };

export const HIDDEN = {
  admin: [NOTIFICATIONS],
  trainer: [
    { path: "roll-call", label: "Roll call", parent: "", live: true,
      empty: "This batch's learners will appear here, everyone starting as present." },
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
