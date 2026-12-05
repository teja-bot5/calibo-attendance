import { Suspense, lazy, useEffect } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import AppShell from "./components/AppShell";
import Placeholder from "./pages/Placeholder";
import More from "./pages/More";
import NotFound from "./pages/NotFound";
import { HIDDEN, ROLES, hrefFor, itemsFor } from "./nav";
import { lastRole, roleFromQuery } from "./lib/devRole";

// Dev-only component sheet for checking the base components by eye. Not in production builds.
const Kit = import.meta.env.DEV ? lazy(() => import("./dev/Kit")) : null;

/** Dev only: ?role=trainer on any URL opens that role's home. */
// "/" handles the param itself (its redirect would otherwise race this one).
function DevRoleParam() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const role = roleFromQuery(search);
    if (role && pathname !== "/") navigate(`/${role}`, { replace: true });
  }, [pathname, search, navigate]);
  return null;
}

function Home() {
  const { search } = useLocation();
  return <Navigate to={hrefFor(roleFromQuery(search) || lastRole(), "")} replace />;
}

function SharedShell() {
  return <AppShell role={lastRole()} />;
}

export default function App() {
  return (
    <>
      <DevRoleParam />
      <Routes>
        <Route path="/" element={<Home />} />

        {ROLES.map((role) => (
          <Route key={role} path={`/${role}`} element={<AppShell role={role} />}>
            {itemsFor(role).map((item) => (
              <Route
                key={item.path || "index"}
                index={!item.path}
                path={item.path || undefined}
                element={<Placeholder title={item.label} empty={item.empty} live={item.live} />}
              />
            ))}
            {HIDDEN[role].map((item) => (
              <Route
                key={item.path}
                path={item.path}
                element={<Placeholder title={item.label} empty={item.empty} live={item.live} child />}
              />
            ))}
            <Route path="more" element={<More role={role} />} />
            <Route path="*" element={<NotFound role={role} />} />
          </Route>
        ))}

        <Route path="/account" element={<SharedShell />}>
          <Route
            path="password"
            element={<Placeholder title="Change password" empty="The form to change your password will appear here." />}
          />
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
