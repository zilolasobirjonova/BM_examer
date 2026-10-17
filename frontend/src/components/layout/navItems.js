import { FiGrid, FiUsers, FiBookOpen, FiClipboard, FiBarChart2, FiEdit3, FiList, FiAward, FiPlayCircle } from 'react-icons/fi';

// Hozircha faqat dashboard sahifalari bor; qolganlari keyingi bosqichlarda yoqiladi (disabled).
export const NAV_ITEMS = {
  admin: [
    { to: '/admin', label: 'Bosh sahifa', icon: FiGrid, end: true },
    { label: 'Foydalanuvchilar', icon: FiUsers, soon: 'Bosqich 4' },
    { label: 'Fanlar', icon: FiBookOpen, soon: 'Bosqich 4' },
    { label: 'Testlar', icon: FiClipboard, soon: 'Bosqich 4' },
    { label: 'Statistika', icon: FiBarChart2, soon: 'Bosqich 4' },
  ],
  teacher: [
    { to: '/teacher', label: 'Bosh sahifa', icon: FiGrid, end: true },
    { label: 'Testlarim', icon: FiEdit3, soon: 'Bosqich 5' },
    { label: 'Savol banki', icon: FiList, soon: 'Bosqich 5' },
    { label: 'Natijalar', icon: FiBarChart2, soon: 'Bosqich 5' },
  ],
  student: [
    { to: '/student', label: 'Bosh sahifa', icon: FiGrid, end: true },
    { label: 'Testlar', icon: FiPlayCircle, soon: 'Bosqich 6' },
    { label: 'Natijalarim', icon: FiAward, soon: 'Bosqich 6' },
  ],
};
