import { translate } from '../../i18n/core';
import { FiGrid, FiUsers, FiBookOpen, FiClipboard, FiBarChart2, FiEdit3, FiList, FiAward, FiPlayCircle, FiBell, FiLayers as FiClasses } from 'react-icons/fi';

// Bildirishnomalar (Bosqich 7b) — barcha rollar uchun.
// Admin: Bosqich 4, teacher: 5a/5b, student: 6a/6b (`soon` = o'chirilgan link; hozir hammasi tayyor).
// Tizim statistikasi alohida sahifa emas, /admin dashboard ichida.
const NOTIFICATIONS_ITEM = item({ to: '/notifications', labelKey: 'layout.nav.notifications', icon: FiBell });

// `labelKey` — tarjima kaliti (Sidebar t(labelKey) qiladi); `label` — o'qilganda joriy tilda (eski kod/testlar uchun getter).
function item(def) {
  return Object.defineProperty(def, 'label', { enumerable: false, get: () => translate(def.labelKey) });
}

export const NAV_ITEMS = {
  admin: [
    item({ to: '/admin', labelKey: 'layout.nav.home', icon: FiGrid, end: true }),
    item({ to: '/admin/users', labelKey: 'layout.nav.users', icon: FiUsers }),
    item({ to: '/admin/subjects', labelKey: 'layout.nav.subjects', icon: FiBookOpen }),
    item({ to: '/admin/tests', labelKey: 'layout.nav.tests', icon: FiClipboard }),
    item({ to: '/admin/classes', labelKey: 'layout.nav.classes', icon: FiClasses }),
    NOTIFICATIONS_ITEM,
  ],
  teacher: [
    item({ to: '/teacher', labelKey: 'layout.nav.home', icon: FiGrid, end: true }),
    item({ to: '/teacher/tests', labelKey: 'layout.nav.myTests', icon: FiEdit3 }),
    item({ to: '/teacher/subjects', labelKey: 'layout.nav.subjects', icon: FiBookOpen }),
    item({ to: '/teacher/classes', labelKey: 'layout.nav.classes', icon: FiClasses }),
    item({ to: '/teacher/banks', labelKey: 'layout.nav.banks', icon: FiList }),
    item({ to: '/teacher/results', labelKey: 'layout.nav.results', icon: FiBarChart2 }),
    NOTIFICATIONS_ITEM,
  ],
  student: [
    item({ to: '/student', labelKey: 'layout.nav.home', icon: FiGrid, end: true }),
    item({ to: '/student/tests', labelKey: 'layout.nav.tests', icon: FiPlayCircle }),
    item({ to: '/student/results', labelKey: 'layout.nav.myResults', icon: FiAward }),
    NOTIFICATIONS_ITEM,
  ],
};
