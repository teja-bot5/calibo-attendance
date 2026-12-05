// Built screens, keyed "role/navPath". Anything not listed renders its placeholder.
// Lazy so each role only downloads its own screens.
import { lazy } from "react";

const Notifications = lazy(() => import("./pages/shared/Notifications"));
const LeavesDesk = lazy(() => import("./pages/shared/LeavesDesk"));

export const SCREENS = {
  "trainer/": lazy(() => import("./pages/trainer/Today")),
  "trainer/roll-call": lazy(() => import("./pages/trainer/RollCall")),
  "trainer/history": lazy(() => import("./pages/trainer/History")),
  "trainer/leaves": LeavesDesk,
  "trainer/batches": lazy(() => import("./pages/trainer/MyBatches")),
  "trainer/requests": lazy(() => import("./pages/trainer/EditRequests")),
  "trainer/notifications": Notifications,
  "admin/leaves": LeavesDesk,
  "admin/notifications": Notifications,
  "learner/": lazy(() => import("./pages/learner/Home")),
  "learner/calendar": lazy(() => import("./pages/learner/Calendar")),
  "learner/leaves": lazy(() => import("./pages/learner/Leaves")),
  "learner/profile": lazy(() => import("./pages/learner/Profile")),
  "learner/notifications": Notifications,
};
