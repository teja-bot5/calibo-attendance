// Dev builds only: switch role by signing in as that role's seeded demo account
// (backend/seed.py; every demo password is in its docstring). In production builds
// `roleFromQuery` returns null and `devSignIn` is never reached, so none of this ships.
export const DEV_ROLES = ["admin", "trainer", "learner"];

const DEMO = {
  admin: "admin@calibo.demo",
  trainer: "ravi.trainer@calibo.demo",
  learner: "priya@calibo.demo",
};
const DEMO_PASSWORD = "Calibo@123";

/** Dev only: the role named by ?role=, or null. */
export function roleFromQuery(search) {
  if (!import.meta.env.DEV) return null;
  const r = new URLSearchParams(search).get("role");
  return DEV_ROLES.includes(r) ? r : null;
}

/** Dev only: sign in as the demo account for `role` through the real login endpoint. */
export async function devSignIn(login, role) {
  if (!import.meta.env.DEV) return null;
  return login(DEMO[role], DEMO_PASSWORD);
}
