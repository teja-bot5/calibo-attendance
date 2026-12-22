import { Suspense, useEffect, useRef } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import AppFrame from "./ui/AppFrame";
import ServerWait from "./ui/ServerWait";
import NotFound, { PublicNotFound } from "./pages/NotFound";
import Login from "./pages/auth/Login";
import ForgotPassword from "./pages/auth/ForgotPassword";
import ResetPassword from "./pages/auth/ResetPassword";
import ChangePassword from "./pages/auth/ChangePassword";
import { SCREENS } from "./screens";
import { ROLES, itemsFor } from "./nav";
import { ROLE_PATH, homeFor, useAuth } from "./lib/auth";
import { devSignIn, roleFromQuery } from "./lib/devRole";

/** Dev only: ?role=trainer on any URL signs in as that role's demo account. */
function DevRoleParam() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { user, ready, login } = useAuth();
  const busy = useRef(false);
  useEffect(() => {
    const role = roleFromQuery(search);
    if (!role || !ready || busy.current) return;
    const strip = () => {
      const rest = new URLSearchParams(search);
      rest.delete("role");
      const onRolePath = pathname.startsWith(`/${role}`);
      const qs = rest.toString();
      navigate(`${onRolePath ? pathname : `/${role}`}${qs ? `?${qs}` : ""}`, { replace: true });
    };
    if (user && ROLE_PATH[user.role] === role) return strip();
    busy.current = true;
    devSignIn(login, role)
      .then(strip)
      .finally(() => (busy.current = false));
  }, [pathname, search, navigate, user, ready, login]);
  return null;
}

// Who was signed in last in this tab. Sign-in only sends someone back to `from` when it was their own
// page (session ran out) or a link opened while nobody was signed in, never the previous person's page.
let lastUserId = null;

/** Signed-in only, and only the user's own role's screens. Temporary password → set it first. */
function RequireAuth({ role, children }) {
  const { user, ready, serverDown } = useAuth();
  const { pathname, search } = useLocation();
  if (user) lastUserId = user.id;
  if (import.meta.env.DEV && roleFromQuery(search)) return null;
  if (!ready) return <ServerWait />;
  if (serverDown) return <ServerWait down />;
  if (!user) return <Navigate to="/login" replace state={{ from: pathname + search, uid: lastUserId }} />;
  if (user.must_change_password && pathname !== "/account/password") return <Navigate to="/account/password" replace />;
  if (role && ROLE_PATH[user.role] !== role) return <Navigate to={homeFor(user)} replace />;
  return children;
}

function Home() {
  const { user, ready, serverDown } = useAuth();
  const { search } = useLocation();
  if (import.meta.env.DEV && roleFromQuery(search)) return null;
  if (!ready) return <ServerWait />;
  if (serverDown) return <ServerWait down />;
  return <Navigate to={user ? homeFor(user) : "/login"} replace />;
}

/** /account on its own: set the password (forced) or the role's profile; never a blank page. */
function AccountIndex() {
  const { user } = useAuth();
  return <Navigate to={user?.must_change_password ? "/account/password" : `${homeFor(user)}/profile`} replace />;
}

/** A path that matches nothing: "Page not found" (inside the app when signed in), never a silent redirect. */
function UnknownRoute() {
  const { user, ready } = useAuth();
  const { search } = useLocation();
  if (import.meta.env.DEV && roleFromQuery(search)) return null;
  if (!ready) return <ServerWait />;
  if (!user) return <PublicNotFound />;
  const role = ROLE_PATH[user.role];
  return (
    <AppFrame role={role}>
      <NotFound role={role} />
    </AppFrame>
  );
}

function AccountRoute() {
  const { user } = useAuth();
  if (user?.must_change_password) return <ChangePassword />;
  return <AppFrame role={ROLE_PATH[user.role]} />;
}

const screen = (role, item) => {
  const Screen = SCREENS[`${role}/${item.path}`];
  return Screen ? (
    <Suspense fallback={null}>
      <Screen role={role} />
    </Suspense>
  ) : (
    <NotFound role={role} />
  );
};

export default function App() {
  return (
    <>
      <DevRoleParam />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />

        {ROLES.map((role) => (
          <Route
            key={role}
            path={`/${role}`}
            element={
              <RequireAuth role={role}>
                <AppFrame role={role} />
              </RequireAuth>
            }
          >
            {itemsFor(role).map((item) => (
              <Route
                key={item.path || "index"}
                index={!item.path}
                path={item.path ? `${item.path}/*` : undefined}
                element={screen(role, item)}
              />
            ))}
            <Route path="*" element={<NotFound role={role} />} />
          </Route>
        ))}

        <Route
          path="/account"
          element={
            <RequireAuth>
              <AccountRoute />
            </RequireAuth>
          }
        >
          <Route index element={<AccountIndex />} />
          <Route path="password" element={<ChangePassword />} />
        </Route>

        <Route path="*" element={<UnknownRoute />} />
      </Routes>
    </>
  );
}
