import { Suspense, lazy, useEffect, useRef } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import AppShell from "./components/AppShell";
import Placeholder from "./pages/Placeholder";
import More from "./pages/More";
import NotFound from "./pages/NotFound";
import Login from "./pages/auth/Login";
import ForgotPassword from "./pages/auth/ForgotPassword";
import ResetPassword from "./pages/auth/ResetPassword";
import ChangePassword from "./pages/auth/ChangePassword";
import { SCREENS } from "./screens";
import { HIDDEN, ROLES, itemsFor } from "./nav";
import { ROLE_PATH, homeFor, useAuth } from "./lib/auth";
import { devSignIn, roleFromQuery } from "./lib/devRole";

// Dev-only component sheet for checking the base components by eye. Not in production builds.
const Kit = import.meta.env.DEV ? lazy(() => import("./dev/Kit")) : null;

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

/** Signed-in only, and only the user's own role's screens. Temporary password → set it first. */
function RequireAuth({ role, children }) {
  const { user, ready } = useAuth();
  const { pathname, search } = useLocation();
  if (!ready || (import.meta.env.DEV && roleFromQuery(search))) return null;
  if (!user) return <Navigate to="/login" replace state={{ from: pathname + search }} />;
  if (user.must_change_password && pathname !== "/account/password") return <Navigate to="/account/password" replace />;
  if (role && ROLE_PATH[user.role] !== role) return <Navigate to={homeFor(user)} replace />;
  return children;
}

function Home() {
  const { user, ready } = useAuth();
  const { search } = useLocation();
  if (!ready || (import.meta.env.DEV && roleFromQuery(search))) return null;
  return <Navigate to={user ? homeFor(user) : "/login"} replace />;
}

function AccountRoute() {
  const { user } = useAuth();
  if (user?.must_change_password) return <ChangePassword />;
  return <AppShell role={ROLE_PATH[user.role]} />;
}

const screen = (role, item, child = false) => {
  const Screen = SCREENS[`${role}/${item.path}`];
  return Screen ? (
    <Suspense fallback={null}>
      <Screen role={role} />
    </Suspense>
  ) : (
    <Placeholder title={item.label} empty={item.empty} live={item.live} child={child} />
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
                <AppShell role={role} />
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
            {HIDDEN[role].map((item) => (
              <Route key={item.path} path={`${item.path}/*`} element={screen(role, item, true)} />
            ))}
            <Route path="more" element={<More role={role} />} />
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
          <Route path="password" element={<ChangePassword />} />
        </Route>

        {Kit && (
          <Route
            path="/dev/kit"
            element={
              <Suspense fallback={null}>
                <Kit />
              </Suspense>
            }
          />
        )}

        <Route path="*" element={<Home />} />
      </Routes>
    </>
  );
}
