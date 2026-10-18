import { FiGrid, FiUsers, FiBookOpen, FiClipboard, FiBarChart2, FiEdit3, FiList, FiAward, FiPlayCircle } from 'react-icons/fi';

// Admin: Bosqich 4, teacher "Testlarim": 5a da tayyor. Qolganlari keyingi bosqichlarda yoqiladi (soon = o'chirilgan link).
// Tizim statistikasi alohida sahifa emas, /admin dashboard ichida.
export const NAV_ITEMS = {
  admin: [
    { to: '/admin', label: 'Bosh sahifa', icon: FiGrid, end: true },
    { to: '/admin/users', label: 'Foydalanuvchilar', icon: FiUsers },
    { to: '/admin/subjects', label: 'Fanlar', icon: FiBookOpen },
    { to: '/admin/tests', label: 'Testlar', icon: FiClipboard },
  ],
  teacher: [
    { to: '/teacher', label: 'Bosh sahifa', icon: FiGrid, end: true },
    { to: '/teacher/tests', label: 'Testlarim', icon: FiEdit3 },
    { label: 'Savol banki', icon: FiList, soon: 'Bosqich 5b' },
    { label: 'Natijalar', icon: FiBarChart2, soon: 'Bosqich 5b' },
  ],
  student: [
    { to: '/student', label: 'Bosh sahifa', icon: FiGrid, end: true },
    { label: 'Testlar', icon: FiPlayCircle, soon: 'Bosqich 6' },
    { label: 'Natijalarim', icon: FiAward, soon: 'Bosqich 6' },
  ],
};
