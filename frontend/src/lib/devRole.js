// Role switch until auth is wired. The URL prefix (/admin, /trainer, /learner) is the role;
// in dev, ?role=trainer on any URL jumps to that role's home. The last role is kept for shared pages.
import { ROLES } from "../nav";

const KEY = "calibo.devRole";

export function rememberRole(role) {
  try { sessionStorage.setItem(KEY, role); } catch { /* private mode */ }
}

export function lastRole() {
  try {
    const r = sessionStorage.getItem(KEY);
    return ROLES.includes(r) ? r : ROLES[0];
  } catch {
    return ROLES[0];
  }
}

/** Dev only: the role named by ?role=, or null. */
export function roleFromQuery(search) {
  if (!import.meta.env.DEV) return null;
  const r = new URLSearchParams(search).get("role");
  return ROLES.includes(r) ? r : null;
}
