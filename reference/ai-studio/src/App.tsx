import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth, UserRole } from './lib/authContext.tsx';
import { ToastProvider } from './lib/toastContext.tsx';

import {
  ChangePasswordPage,
  ForgotPasswordPage,
  LoginPage,
  ProfilePage,
  ResetPasswordPage,
} from './pages/common/LoginPages.tsx';

import { LearnerHomePage } from './pages/learner/LearnerHomePage.tsx';
import { MonthlyCalendarPage, MyAttendancePage } from './pages/learner/LearnerAttendancePages.tsx';
import { ApplyLeavePage, LeaveDetailsPage, MyLeavesPage } from './pages/learner/LearnerLeavePages.tsx';

import { TrainerHomePage } from './pages/trainer/TrainerHomePage.tsx';
import { TrainerMarkPage } from './pages/trainer/TrainerMarkPage.tsx';
import { TrainerBatchDetailPage, TrainerBatchesPage, TrainerHistoryPage } from './pages/trainer/TrainerPages.tsx';
import { TrainerLeavesPage, TrainerReportsPage } from './pages/trainer/TrainerLeavesAndReportsPages.tsx';

import { AdminDashboardPage } from './pages/admin/AdminDashboardPage.tsx';
import { AdminBatchDetailPage, AdminBatchesListPage } from './pages/admin/AdminBatchesPage.tsx';
import { AdminLearnerAssignmentPage, AdminTrainerAssignmentPage } from './pages/admin/AdminAssignmentsPage.tsx';
import { AdminLearnerDetailPage, AdminLearnersPage, AdminTrainersPage } from './pages/admin/AdminPeoplePages.tsx';
import {
  AdminAttendancePage,
  AdminHolidaysPage,
  AdminLeavesPage,
  AdminRequestsPage,
  AdminSettingsPage,
} from './pages/admin/AdminOperationsPages.tsx';
import { AdminReportsPage } from './pages/admin/AdminReportsPage.tsx';

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--paper)] text-[14px] text-[var(--ink-2)]">
        Loading…
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.mustChangePassword) return <Navigate to="/account/password" replace />;
  return <Navigate to={`/${user.role.toLowerCase()}`} replace />;
}

function RequireAuth({
  roles,
  children,
}: {
  roles?: UserRole[];
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--paper)] text-[14px] text-[var(--ink-2)]">
        Loading…
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (user.mustChangePassword && location.pathname !== '/account/password') {
    return <Navigate to="/account/password" replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to={`/${user.role.toLowerCase()}`} replace />;
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/" element={<HomeRedirect />} />

            {/* Common */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route
              path="/account"
              element={
                <RequireAuth>
                  <ProfilePage />
                </RequireAuth>
              }
            />
            <Route
              path="/account/password"
              element={
                <RequireAuth>
                  <ChangePasswordPage />
                </RequireAuth>
              }
            />

            {/* Admin (15 screens) */}
            <Route path="/admin" element={<RequireAuth roles={['ADMIN']}><AdminDashboardPage /></RequireAuth>} />
            <Route path="/admin/batches" element={<RequireAuth roles={['ADMIN']}><AdminBatchesListPage /></RequireAuth>} />
            <Route path="/admin/batches/:id" element={<RequireAuth roles={['ADMIN']}><AdminBatchDetailPage /></RequireAuth>} />
            <Route path="/admin/trainers" element={<RequireAuth roles={['ADMIN']}><AdminTrainersPage /></RequireAuth>} />
            <Route path="/admin/learners" element={<RequireAuth roles={['ADMIN']}><AdminLearnersPage /></RequireAuth>} />
            <Route path="/admin/learners/:id" element={<RequireAuth roles={['ADMIN']}><AdminLearnerDetailPage /></RequireAuth>} />
            <Route path="/admin/assignments/trainers" element={<RequireAuth roles={['ADMIN']}><AdminTrainerAssignmentPage /></RequireAuth>} />
            <Route path="/admin/assignments/learners" element={<RequireAuth roles={['ADMIN']}><AdminLearnerAssignmentPage /></RequireAuth>} />
            <Route path="/admin/attendance" element={<RequireAuth roles={['ADMIN']}><AdminAttendancePage /></RequireAuth>} />
            <Route path="/admin/leaves" element={<RequireAuth roles={['ADMIN']}><AdminLeavesPage /></RequireAuth>} />
            <Route path="/admin/reports" element={<Navigate to="/admin/reports/monthly" replace />} />
            <Route path="/admin/reports/daily" element={<RequireAuth roles={['ADMIN']}><AdminReportsPage mode="daily" /></RequireAuth>} />
            <Route path="/admin/reports/monthly" element={<RequireAuth roles={['ADMIN']}><AdminReportsPage mode="monthly" /></RequireAuth>} />
            <Route path="/admin/reports/learner" element={<RequireAuth roles={['ADMIN']}><AdminReportsPage mode="learner" /></RequireAuth>} />
            <Route path="/admin/reports/batches" element={<RequireAuth roles={['ADMIN']}><AdminReportsPage mode="batches" /></RequireAuth>} />
            <Route path="/admin/holidays" element={<RequireAuth roles={['ADMIN']}><AdminHolidaysPage /></RequireAuth>} />
            <Route path="/admin/settings" element={<RequireAuth roles={['ADMIN']}><AdminSettingsPage /></RequireAuth>} />
            <Route path="/admin/requests" element={<RequireAuth roles={['ADMIN']}><AdminRequestsPage /></RequireAuth>} />

            {/* Trainer (8 screens) */}
            <Route path="/trainer" element={<RequireAuth roles={['TRAINER']}><TrainerHomePage /></RequireAuth>} />
            <Route path="/trainer/batches" element={<RequireAuth roles={['TRAINER']}><TrainerBatchesPage /></RequireAuth>} />
            <Route path="/trainer/batches/:id" element={<RequireAuth roles={['TRAINER']}><TrainerBatchDetailPage /></RequireAuth>} />
            <Route path="/trainer/mark" element={<RequireAuth roles={['TRAINER']}><TrainerMarkPage /></RequireAuth>} />
            <Route path="/trainer/history" element={<RequireAuth roles={['TRAINER']}><TrainerHistoryPage /></RequireAuth>} />
            <Route path="/trainer/leaves" element={<RequireAuth roles={['TRAINER']}><TrainerLeavesPage /></RequireAuth>} />
            <Route path="/trainer/leaves/:id" element={<RequireAuth roles={['TRAINER']}><TrainerLeavesPage /></RequireAuth>} />
            <Route path="/trainer/reports" element={<RequireAuth roles={['TRAINER']}><TrainerReportsPage /></RequireAuth>} />

            {/* Learner (7 screens) */}
            <Route path="/learner" element={<RequireAuth roles={['LEARNER']}><LearnerHomePage /></RequireAuth>} />
            <Route path="/learner/attendance" element={<RequireAuth roles={['LEARNER']}><MyAttendancePage /></RequireAuth>} />
            <Route path="/learner/calendar" element={<RequireAuth roles={['LEARNER']}><MonthlyCalendarPage /></RequireAuth>} />
            <Route path="/learner/leaves/new" element={<RequireAuth roles={['LEARNER']}><ApplyLeavePage /></RequireAuth>} />
            <Route path="/learner/leaves" element={<RequireAuth roles={['LEARNER']}><MyLeavesPage /></RequireAuth>} />
            <Route path="/learner/leaves/:id" element={<RequireAuth roles={['LEARNER']}><LeaveDetailsPage /></RequireAuth>} />

            <Route path="*" element={<HomeRedirect />} />
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
