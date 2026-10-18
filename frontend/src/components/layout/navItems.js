import { FiGrid, FiUsers, FiBookOpen, FiClipboard, FiBarChart2, FiEdit3, FiList, FiAward, FiPlayCircle } from 'react-icons/fi';

// Admin: Bosqich 4, teacher: 5a/5b, student: 6a/6b (`soon` = o'chirilgan link; hozir hammasi tayyor).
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
    { to: '/teacher/banks', label: 'Savol banki', icon: FiList },
    { to: '/teacher/results', label: 'Natijalar', icon: FiBarChart2 },
  ],
  student: [
    { to: '/student', label: 'Bosh sahifa', icon: FiGrid, end: true },
    { to: '/student/tests', label: 'Testlar', icon: FiPlayCircle },
    { to: '/student/results', label: 'Natijalarim', icon: FiAward },
  ],
};
