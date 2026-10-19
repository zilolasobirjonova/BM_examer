import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import AppLayout from './components/layout/AppLayout';
import ErrorBoundary from './components/common/ErrorBoundary';
import { NotificationsProvider } from './context/NotificationsContext';
import ProtectedRoute from './components/routing/ProtectedRoute';
import PublicOnlyRoute from './components/routing/PublicOnlyRoute';
import RoleRoute from './components/routing/RoleRoute';
import HomeRedirect from './components/routing/HomeRedirect';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import Loader from './components/common/Spinner';
import NotFound from './pages/NotFound';
import useTheme from './hooks/useTheme';
import { ROLES } from './utils/roles';

// Admin/teacher sahifalari (recharts, KaTeX) va profil faqat kerak bo'lganda yuklanadi — boshlang'ich bundle kichik qoladi.
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers'));
const AdminSubjects = lazy(() => import('./pages/admin/AdminSubjects'));
const AdminTests = lazy(() => import('./pages/admin/AdminTests'));
const AdminTestDetail = lazy(() => import('./pages/admin/AdminTestDetail'));
const TeacherDashboard = lazy(() => import('./pages/teacher/TeacherDashboard'));
const TeacherTests = lazy(() => import('./pages/teacher/TeacherTests'));
const TeacherTestNew = lazy(() => import('./pages/teacher/TeacherTestNew'));
const TeacherTestDetail = lazy(() => import('./pages/teacher/TeacherTestDetail'));
const TeacherResults = lazy(() => import('./pages/teacher/TeacherResults'));
const AttemptDetail = lazy(() => import('./pages/teacher/AttemptDetail'));
const TeacherBanks = lazy(() => import('./pages/teacher/TeacherBanks'));
const TeacherBankDetail = lazy(() => import('./pages/teacher/TeacherBankDetail'));
const StudentDashboard = lazy(() => import('./pages/student/StudentDashboard'));
const StudentTests = lazy(() => import('./pages/student/StudentTests'));
const StudentTestDetail = lazy(() => import('./pages/student/StudentTestDetail'));
const StudentResult = lazy(() => import('./pages/student/StudentResult'));
const StudentResults = lazy(() => import('./pages/student/StudentResults'));
const StudentLeaderboard = lazy(() => import('./pages/student/StudentLeaderboard'));
const TakeTest = lazy(() => import('./pages/student/take/TakeTest'));
const Profile = lazy(() => import('./pages/Profile'));
const Notifications = lazy(() => import('./pages/Notifications'));

export default function App() {
  const { isDark } = useTheme();

  return (
    <NotificationsProvider>
      <Routes>
        <Route element={<PublicOnlyRoute />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          {/* Test yechish: to'liq ekranli minimal sahifa (AppLayout/Sidebar yo'q), faqat o'quvchi. */}
          <Route element={<RoleRoute roles={[ROLES.STUDENT]} />}>
            <Route
              path="student/take/:id"
              element={
                // Imtihon: chegara javoblarni YO'QOTMAYDI (autosave navbati va mahalliy nusxa komponentdan tashqarida saqlanadi).
                <ErrorBoundary variant="exam">
                  <Suspense fallback={<Loader fullscreen label="Test yuklanmoqda…" />}>
                    <TakeTest />
                  </Suspense>
                </ErrorBoundary>
              }
            />
          </Route>

          <Route element={<AppLayout />}>
            <Route index element={<HomeRedirect />} />

            <Route element={<RoleRoute roles={[ROLES.ADMIN]} />}>
              <Route path="admin">
                <Route index element={<AdminDashboard />} />
                <Route path="users" element={<AdminUsers />} />
                <Route path="subjects" element={<AdminSubjects />} />
                <Route path="tests" element={<AdminTests />} />
                <Route path="tests/:id" element={<AdminTestDetail />} />
              </Route>
            </Route>

            <Route path="profile" element={<Profile />} />
            <Route path="notifications" element={<Notifications />} />

            <Route element={<RoleRoute roles={[ROLES.TEACHER]} />}>
              <Route path="teacher">
                <Route index element={<TeacherDashboard />} />
                <Route path="tests" element={<TeacherTests />} />
                <Route path="tests/new" element={<TeacherTestNew />} />
                <Route path="tests/:id" element={<TeacherTestDetail />} />
                <Route path="tests/:id/attempts/:attemptId" element={<AttemptDetail />} />
                <Route path="results" element={<TeacherResults />} />
                <Route path="banks" element={<TeacherBanks />} />
                <Route path="banks/:id" element={<TeacherBankDetail />} />
              </Route>
            </Route>

            <Route element={<RoleRoute roles={[ROLES.STUDENT]} />}>
              <Route path="student">
                <Route index element={<StudentDashboard />} />
                <Route path="tests" element={<StudentTests />} />
                <Route path="tests/:id" element={<StudentTestDetail />} />
                <Route path="tests/:id/leaderboard" element={<StudentLeaderboard />} />
                <Route path="results" element={<StudentResults />} />
                <Route path="results/:attemptId" element={<StudentResult />} />
              </Route>
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>

      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3500,
          style: {
            background: isDark ? '#1b2140' : '#ffffff',
            color: isDark ? '#e8eaf6' : '#1b1f3b',
            border: `1px solid ${isDark ? 'rgba(255,255,255,0.12)' : 'rgba(27,31,59,0.14)'}`,
          },
        }}
      />
    </NotificationsProvider>
  );
}
