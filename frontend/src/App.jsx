import { Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import AppLayout from './components/layout/AppLayout';
import ProtectedRoute from './components/routing/ProtectedRoute';
import PublicOnlyRoute from './components/routing/PublicOnlyRoute';
import RoleRoute from './components/routing/RoleRoute';
import HomeRedirect from './components/routing/HomeRedirect';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import AdminDashboard from './pages/admin/AdminDashboard';
import TeacherDashboard from './pages/teacher/TeacherDashboard';
import StudentDashboard from './pages/student/StudentDashboard';
import NotFound from './pages/NotFound';
import useTheme from './hooks/useTheme';
import { ROLES } from './utils/roles';

export default function App() {
  const { isDark } = useTheme();

  return (
    <>
      <Routes>
        <Route element={<PublicOnlyRoute />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route index element={<HomeRedirect />} />

            <Route element={<RoleRoute roles={[ROLES.ADMIN]} />}>
              <Route path="admin">
                <Route index element={<AdminDashboard />} />
              </Route>
            </Route>

            <Route element={<RoleRoute roles={[ROLES.TEACHER]} />}>
              <Route path="teacher">
                <Route index element={<TeacherDashboard />} />
              </Route>
            </Route>

            <Route element={<RoleRoute roles={[ROLES.STUDENT]} />}>
              <Route path="student">
                <Route index element={<StudentDashboard />} />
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
    </>
  );
}
