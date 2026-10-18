import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup, configure } from '@testing-library/react';

// findBy*/waitFor standart 1 s: 2 yadroli, yuklangan mashinada (boshqa jarayonlar parallel yuradi) yetmaydi va
// testlar "flaky" bo'ladi. Muvaffaqiyatli testga ta'sir qilmaydi (shart bajarilishi bilan qaytadi); faqat xato holati kechroq bildiriladi.
configure({ asyncUtilTimeout: 5000 });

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
  try {
    localStorage.clear();
  } catch {
    /* ignore */
  }
});
