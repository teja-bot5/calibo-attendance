import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { homeFor, useAuth } from "./lib/auth";
import AppShell from "./components/AppShell";
import { Spinner } from "./components/ui";
import Login from "./pages/Login";
import ChangePassword from "./pages/ChangePassword";
import ComingSoon from "./pages/ComingSoon";
import MarkAttendance from "./pages/staff/MarkAttendance";
import LeaveRequests from "./pages/staff/LeaveRequests";
import LearnerHome from "./pages/learner/LearnerHome";
import MyLeaves from "./pages/learner/MyLeaves";

/** Front-end guard for nicer UX. The real protection is on the API (every endpoint checks role + scope). */
function RequireRole({ roles, children }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <Spinner label="Starting" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (user.must_change_password && location.pathname !== "/account/password") return <Navigate to="/account/password" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;
  return children;
}

function Home() {
  const { user, ready } = useAuth();
  if (!ready) return <Spinner label="Starting" />;
  return <Navigate to={user ? homeFor(user.role) : "/login"} replace />;
}

// Notification links like /leaves/12 land on the right leave screen for the role.
function LeaveLink() {
  const { user } = useAuth();
  return <Navigate to={`${homeFor(user.role)}/leaves`} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<Home />} />

      <Route element={<RequireRole><AppShell /></RequireRole>}>
        <Route path="/account/password" element={<ChangePassword />} />
        <Route path="/leaves/:id" element={<LeaveLink />} />

        {/* ---------- Admin ---------- */}
        <Route path="/admin" element={<RequireRole roles={["ADMIN"]}><ComingSoon title="Admin dashboard" spec={[
          "Totals: learners, trainers, active batches", "Today: present / absent / on leave / not marked",
          "Pending leave count (links to Leaves)", "Academy attendance % this month", "API: GET /api/dashboard/admin"]} /></RequireRole>} />
        <Route path="/admin/attendance" element={<RequireRole roles={["ADMIN"]}><MarkAttendance /></RequireRole>} />
        <Route path="/admin/leaves" element={<RequireRole roles={["ADMIN"]}><LeaveRequests /></RequireRole>} />
        <Route path="/admin/batches" element={<RequireRole roles={["ADMIN"]}><ComingSoon title="Batches" spec={[
          "List + create + edit batches, status Active/Completed/Inactive", "Assign trainers", "See learners per batch"]} /></RequireRole>} />
        <Route path="/admin/people" element={<RequireRole roles={["ADMIN"]}><ComingSoon title="Trainers & learners" spec={[
          "Add / edit / activate / deactivate", "Assign learner to batch, transfer with history", "CSV import (stretch)"]} /></RequireRole>} />
        <Route path="/admin/reports" element={<RequireRole roles={["ADMIN"]}><ComingSoon title="Reports" spec={[
          "Daily, monthly, individual learner, batch-wise", "CSV / Excel export"]} /></RequireRole>} />
        <Route path="/admin/settings" element={<RequireRole roles={["ADMIN"]}><ComingSoon title="Settings & holidays" spec={[
          "Trainer can approve leave (on/off)", "Trainer edit window (days)", "Past-date leave window", "Working weekdays", "Holidays list"]} /></RequireRole>} />

        {/* ---------- Trainer ---------- */}
        <Route path="/trainer" element={<RequireRole roles={["TRAINER"]}><MarkAttendance /></RequireRole>} />
        <Route path="/trainer/leaves" element={<RequireRole roles={["TRAINER"]}><LeaveRequests /></RequireRole>} />
        <Route path="/trainer/batches" element={<RequireRole roles={["TRAINER"]}><ComingSoon title="My batches" spec={[
          "Assigned batches with dates + learner count", "Learner list with contact info", "Batch attendance %"]} /></RequireRole>} />
        <Route path="/trainer/reports" element={<RequireRole roles={["TRAINER"]}><ComingSoon title="Batch reports" spec={[
          "Daily + monthly reports for assigned batches only", "Export CSV"]} /></RequireRole>} />

        {/* ---------- Learner ---------- */}
        <Route path="/learner" element={<RequireRole roles={["LEARNER"]}><LearnerHome /></RequireRole>} />
        <Route path="/learner/leaves" element={<RequireRole roles={["LEARNER"]}><MyLeaves /></RequireRole>} />
        <Route path="/learner/leaves/:id" element={<RequireRole roles={["LEARNER"]}><MyLeaves /></RequireRole>} />
        <Route path="/learner/attendance" element={<RequireRole roles={["LEARNER"]}><ComingSoon title="My attendance" spec={[
          "Month calendar: green present, red absent, yellow late, blue leave, grey holiday",
          "Month switcher + monthly %", "API: GET /api/attendance/learner/{id}/calendar?month="]} /></RequireRole>} />
      </Route>

      <Route path="*" element={<Home />} />
    </Routes>
  );
}
