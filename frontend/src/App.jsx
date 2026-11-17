import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import AppLayout from './components/layout/AppLayout';
import ErrorBoundary from './components/common/ErrorBoundary';
import { NotificationsProvider } from './context/NotificationsContext';
import ProtectedRoute from './components/routing/ProtectedRoute';
import PublicOnlyRoute from './components/routing/PublicOnlyRoute';
import RoleRoute from './components/routing/RoleRoute';
import RootRoute from './components/routing/RootRoute';
import PublicLayout from './components/public/PublicLayout';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import ForgotPassword from './pages/auth/ForgotPassword';
import ChangePassword from './pages/auth/ChangePassword';
import { ExamSkeleton } from './components/common/PageSkeleton';
import NotFound from './pages/NotFound';
import useRobots from './hooks/useRobots';
import useMediaQuery from './hooks/useMediaQuery';
import { MOBILE_QUERY, toasterProps } from './utils/toastConfig';
import { ROLES } from './utils/roles';
import { loaders } from './utils/routeLoaders';

// Admin/teacher sahifalari (recharts, KaTeX) va profil faqat kerak bo'lganda yuklanadi — boshlang'ich bundle kichik qoladi.
const AdminDashboard = lazy(loaders.AdminDashboard);
const AdminUsers = lazy(loaders.AdminUsers);
const AdminSubjects = lazy(loaders.AdminSubjects);
const TeacherSubjects = lazy(loaders.TeacherSubjects);
const AdminTests = lazy(loaders.AdminTests);
const AdminTestDetail = lazy(loaders.AdminTestDetail);
const AdminClasses = lazy(loaders.AdminClasses);
const AdminClassDetail = lazy(loaders.AdminClassDetail);
const TeacherDashboard = lazy(loaders.TeacherDashboard);
const TeacherTests = lazy(loaders.TeacherTests);
const TeacherTestNew = lazy(loaders.TeacherTestNew);
const TeacherTestDetail = lazy(loaders.TeacherTestDetail);
const TeacherResults = lazy(loaders.TeacherResults);
const AttemptDetail = lazy(loaders.AttemptDetail);
const TeacherBanks = lazy(loaders.TeacherBanks);
const TeacherBankDetail = lazy(loaders.TeacherBankDetail);
const TeacherClasses = lazy(loaders.TeacherClasses);
const TeacherClassDetail = lazy(loaders.TeacherClassDetail);
const StudentDashboard = lazy(loaders.StudentDashboard);
const StudentTests = lazy(loaders.StudentTests);
const StudentTestDetail = lazy(loaders.StudentTestDetail);
const StudentResult = lazy(loaders.StudentResult);
const StudentResults = lazy(loaders.StudentResults);
const StudentLeaderboard = lazy(loaders.StudentLeaderboard);
const TakeTest = lazy(loaders.TakeTest);
const Profile = lazy(loaders.Profile);
const Notifications = lazy(loaders.Notifications);
const About = lazy(loaders.About);
const Guide = lazy(loaders.Guide);
const Privacy = lazy(loaders.Privacy);
const Terms = lazy(loaders.Terms);
const VerifyCertificate = lazy(loaders.VerifyCertificate);

export default function App() {
  const isMobile = useMediaQuery(MOBILE_QUERY);
  useRobots(); // <meta name="robots">: /, /login, /register, /about, /guide, /verify — index; qolgan hamma marshrut noindex

  return (
    <NotificationsProvider>
      <Routes>
        {/* "/": mehmon -> landing, kirgan foydalanuvchi -> o'z paneli (RootRoute). Ommaviy sahifalar autentifikatsiyasiz ochiladi. */}
        <Route index element={<RootRoute />} />
        <Route element={<PublicLayout />}>
          <Route path="about" element={<About />} />
          <Route path="guide" element={<Guide />} />
          <Route path="privacy" element={<Privacy />} />
          <Route path="terms" element={<Terms />} />
          <Route path="verify" element={<VerifyCertificate />} />
          <Route path="verify/:code" element={<VerifyCertificate />} />
        </Route>

        <Route element={<PublicOnlyRoute />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          {/* Majburiy parol almashtirish (must_change_password): layout'siz karta; ProtectedRoute boshqa marshrutlarni shu yerga yo'naltiradi. */}
          <Route path="change-password" element={<ChangePassword />} />

          {/* Test yechish: to'liq ekranli minimal sahifa (AppLayout/Sidebar yo'q), faqat o'quvchi. */}
          <Route element={<RoleRoute roles={[ROLES.STUDENT]} />}>
            <Route
              path="student/take/:id"
              element={
                // Imtihon: chegara javoblarni YO'QOTMAYDI (autosave navbati va mahalliy nusxa komponentdan tashqarida saqlanadi).
                <ErrorBoundary variant="exam">
                  <Suspense fallback={<ExamSkeleton />}>
                    <TakeTest />
                  </Suspense>
                </ErrorBoundary>
              }
            />
          </Route>

          <Route element={<AppLayout />}>
            <Route element={<RoleRoute roles={[ROLES.ADMIN]} />}>
              <Route path="admin">
                <Route index element={<AdminDashboard />} />
                <Route path="users" element={<AdminUsers />} />
                <Route path="subjects" element={<AdminSubjects />} />
                <Route path="tests" element={<AdminTests />} />
                <Route path="tests/:id" element={<AdminTestDetail />} />
                <Route path="classes" element={<AdminClasses />} />
                <Route path="classes/:id" element={<AdminClassDetail />} />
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
                <Route path="subjects" element={<TeacherSubjects />} />
                <Route path="results" element={<TeacherResults />} />
                <Route path="banks" element={<TeacherBanks />} />
                <Route path="banks/:id" element={<TeacherBankDetail />} />
                <Route path="classes" element={<TeacherClasses />} />
                <Route path="classes/:id" element={<TeacherClassDetail />} />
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

      <Toaster {...toasterProps({ isMobile })} />
    </NotificationsProvider>
  );
}
