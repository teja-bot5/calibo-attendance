// Built screens, keyed "role/navPath". Anything not listed renders its placeholder.
// Lazy so each role only downloads its own screens.
import { lazy } from "react";

export const SCREENS = {
  "trainer/roll-call": lazy(() => import("./pages/trainer/RollCall")),
};
