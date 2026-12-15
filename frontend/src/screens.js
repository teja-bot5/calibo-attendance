// Built screens, keyed "role/navPath". Anything not listed renders Not found.
// Lazy so each role only downloads its own screens.
import { lazy } from "react";

const Notifications = lazy(() => import("./pages/shared/Notifications"));
const LeavesDesk = lazy(() => import("./pages/shared/LeavesDesk"));
const Reports = lazy(() => import("./pages/shared/Reports"));

export const SCREENS = {
  "admin/": lazy(() => import("./pages/admin/Today")),
  "admin/attendance": lazy(() => import("./pages/admin/Attendance")),
  "admin/batches": lazy(() => import("./pages/admin/Batches")),
  "admin/learners": lazy(() => import("./pages/admin/Learners")),
  "admin/leaves": lazy(() => import("./pages/admin/Leaves")),
  "admin/requests": lazy(() => import("./pages/admin/Requests")),
  "admin/reports": lazy(() => import("./pages/admin/Reports")),
  "admin/trainers": lazy(() => import("./pages/admin/Trainers")),
  "admin/holidays": lazy(() => import("./pages/admin/Holidays")),
  "admin/sessions": lazy(() => import("./pages/admin/Sessions")),
  "admin/rules": lazy(() => import("./pages/admin/Rules")),
  "admin/notifications": Notifications,
  "admin/profile": lazy(() => import("./pages/admin/Profile")),
  "trainer/": lazy(() => import("./pages/trainer/Today")),
  "trainer/roll-call": lazy(() => import("./pages/trainer/RollCall")),
  "trainer/sessions": lazy(() => import("./pages/trainer/Sessions")),
  "trainer/history": lazy(() => import("./pages/trainer/History")),
  "trainer/leaves": LeavesDesk,
  "trainer/batches": lazy(() => import("./pages/trainer/MyBatches")),
  "trainer/requests": lazy(() => import("./pages/trainer/EditRequests")),
  "trainer/reports": Reports,
  "trainer/notifications": Notifications,
  "trainer/profile": lazy(() => import("./pages/trainer/Profile")),
  "learner/": lazy(() => import("./pages/learner/Home")),
  "learner/calendar": lazy(() => import("./pages/learner/Calendar")),
  "learner/leaves": lazy(() => import("./pages/learner/Leaves")),
  "learner/profile": lazy(() => import("./pages/learner/Profile")),
  "learner/notifications": Notifications,
};
