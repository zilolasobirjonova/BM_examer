import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup, configure } from '@testing-library/react';
import axios from 'axios';
import client from '../api/client';
import { loadLanguage, resetI18nForTests } from '../i18n/core';

// Bosqich 16a: mavjud testlar o'zbekcha matnlarni tekshiradi. jsdom'ning standart tili 'en-US' => til detektori 'en' tanlab
// butun to'plamni yiqitardi. Shuning uchun brauzer tili 'uz-UZ' deb belgilanadi va uz lug'ati OLDINDAN yuklanadi (sinxron t()).
// Boshqa tilni sinovdan o'tkazuvchi testlar: `await setLanguage('ru')` (afterEach 'uz' ga qaytaradi).
for (const [prop, value] of [
  ['language', 'uz-UZ'],
  ['languages', ['uz-UZ', 'uz']],
]) {
  Object.defineProperty(window.navigator, prop, { value, configurable: true });
}
await loadLanguage('uz');

// findBy*/waitFor standart 1 s: 2 yadroli, yuklangan mashinada (boshqa jarayonlar parallel yuradi) yetmaydi va
// testlar "flaky" bo'ladi. Muvaffaqiyatli testga ta'sir qilmaydi (shart bajarilishi bilan qaytadi); faqat xato holati kechroq bildiriladi.
configure({ asyncUtilTimeout: 5000 });

// Bildirishnomalar polling'i (NotificationsProvider) butun ilova renderlanadigan HAR BIR testda ishga tushadi. Haqiqiy tarmoqqa
// chiqmasligi uchun (mahalliy backend ishlab turgan bo'lsa 401 -> refresh -> chiqish testni buzardi) standart adapter
// /notifications/ so'rovlariga bo'sh javob beradi. O'z adapterini o'rnatgan testlar (client.defaults.adapter = ...) buni almashtiradi.
const realAdapter = axios.getAdapter(client.defaults.adapter);
client.defaults.adapter = (config) => {
  if (/\/notifications\//.test(String(config.url))) {
    const data = /unread-count/.test(String(config.url)) ? { count: 0 } : { count: 0, next: null, previous: null, results: [] };
    return Promise.resolve({ data, status: 200, statusText: 'OK', headers: {}, config, request: {} });
  }
  // Bosqich 8: o'quvchi dashboard/profilidagi "Mening sinflarim" (GET /classes/) va test formasi/natijalar sinf ro'yxati —
  // API'ni mock qilmagan testlar ham haqiqiy tarmoqqa chiqmasligi uchun bo'sh sahifa qaytariladi.
  if (/^\/classes\/$/.test(String(config.url)) && (config.method || 'get') === 'get') {
    return Promise.resolve({ data: { count: 0, next: null, previous: null, results: [] }, status: 200, statusText: 'OK', headers: {}, config, request: {} });
  }
  return realAdapter(config);
};

// jsdom'da matchMedia yo'q (react-hot-toast ishlatadi).
if (!window.matchMedia) {
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  });
}

// jsdom'da ResizeObserver yo'q (recharts ResponsiveContainer ishlatadi).
if (!window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

afterEach(() => {
  cleanup();
  resetI18nForTests();
  try {
    localStorage.clear();
  } catch {
    /* ignore */
  }
});
