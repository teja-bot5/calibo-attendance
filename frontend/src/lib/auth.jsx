// Signed-in user (JWT in localStorage). The role in the token decides the home screen and the nav;
// the server checks it again on every request (RBAC), so this is only for showing the right screens.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, setUnauthorizedHandler, tokenStore } from "./api";

const AuthContext = createContext(null);

// API roles → URL prefix.
export const ROLE_PATH = { ADMIN: "admin", TRAINER: "trainer", LEARNER: "learner" };
export const homeFor = (user) => (user ? `/${ROLE_PATH[user.role]}` : "/login");

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  // The API couldn't be reached while restoring the session (free server asleep or down): keep the token.
  const [serverDown, setServerDown] = useState(false);
  // Why the user landed on the sign-in screen without asking to ("Your session ended…").
  const [notice, setNotice] = useState(null);

  const logout = useCallback((why = null) => {
    tokenStore.clear();
    setUser(null);
    setNotice(why);
  }, []);

  useEffect(() => {
    // A token issued before a password change is refused with its own message; show that one as it is.
    setUnauthorizedHandler((why) => logout(/password was changed/i.test(why || "") ? why : "Your session ended. Sign in again to carry on."));
    if (!tokenStore.get()) {
      setReady(true);
      return;
    }
    api("/api/auth/me", { quiet: true })
      .then(setUser)
      .catch((e) => {
        // Only a real "not signed in" answer ends the session; a network or server error keeps it.
        if (e?.status === 0 || e?.status >= 500) setServerDown(true);
        else tokenStore.clear();
      })
      .finally(() => setReady(true));
  }, [logout]);

  const accept = useCallback((res) => {
    tokenStore.set(res.access_token);
    setNotice(null);
    setUser(res.user);
    return res.user;
  }, []);

  const login = useCallback(
    async (loginId, password) => accept(await api("/api/auth/login", { method: "POST", body: { login: loginId, password }, quiet: true })),
    [accept],
  );

  const value = useMemo(
    () => ({ user, ready, serverDown, notice, login, logout, accept, setUser }),
    [user, ready, serverDown, notice, login, logout, accept],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
