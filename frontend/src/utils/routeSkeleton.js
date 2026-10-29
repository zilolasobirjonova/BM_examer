import { loaderNameFor } from './prefetchRoute';

// Sahifa (loader nomi) -> skeleton varianti. Yangi sahifa qo'shilsa: routeLoaders.js + shu jadval (test ikkalasini tekshiradi).
const VARIANT_BY_PAGE = {
  AdminDashboard: 'dashboard',
  TeacherDashboard: 'dashboard',
  StudentDashboard: 'dashboard',
  AdminUsers: 'table',
  AdminSubjects: 'table',
  AdminTests: 'table',
  AdminClasses: 'table',
  TeacherClasses: 'table',
  TeacherTests: 'table',
  TeacherResults: 'table',
  TeacherSubjects: 'table',
  TeacherBanks: 'table',
  StudentResults: 'table',
  Notifications: 'table',
  StudentTests: 'cards',
  TeacherTestNew: 'form',
  Profile: 'form',
  AdminTestDetail: 'detail',
  AdminClassDetail: 'detail',
  TeacherClassDetail: 'detail',
  TeacherTestDetail: 'detail',
  AttemptDetail: 'detail',
  TeacherBankDetail: 'detail',
  StudentTestDetail: 'detail',
  StudentResult: 'detail',
  StudentLeaderboard: 'detail',
  TakeTest: 'exam',
  // Ommaviy sahifalar PublicLayout ichida (o'z Suspense fallback'i bor); variant jadvalni to'liq saqlash uchun.
  Landing: 'detail',
  About: 'detail',
  Guide: 'detail',
  Privacy: 'detail',
  Terms: 'detail',
  VerifyCertificate: 'detail',
};

export const SKELETON_PAGES = Object.freeze(Object.keys(VARIANT_BY_PAGE));

/** Yo'l uchun skeleton varianti ('dashboard' | 'table' | 'cards' | 'form' | 'detail' | 'exam'); noma'lum yo'l — 'dashboard'. */
export function skeletonVariantFor(pathname) {
  const name = loaderNameFor(pathname);
  return (name && VARIANT_BY_PAGE[name]) || 'dashboard';
}
