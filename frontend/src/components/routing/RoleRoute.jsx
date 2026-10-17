import { Outlet } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import Forbidden from '../../pages/Forbidden';

/**
 * Rolga qarab cheklash (ProtectedRoute ichida ishlatiladi). Ruxsatsiz rol uchun
 * redirect emas, 403 sahifasi ko'rsatiladi (manzil o'zgarmaydi).
 */
export default function RoleRoute({ roles }) {
  const { user } = useAuth();
  if (!user || !roles.includes(user.role)) return <Forbidden />;
  return <Outlet />;
}
