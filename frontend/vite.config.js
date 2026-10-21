import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import brand from './vite-plugins/brand.js';

// API manzili: VITE_API_URL orqali (src/api/client.js). Proxy ishlatilmaydi —
// backend'da CORS 5173 port uchun sozlangan, shuning uchun brauzer to'g'ridan-to'g'ri
// http://127.0.0.1:8000/api/ ga murojaat qiladi.
// KaTeX CSS har shrift uchun woff2 + woff + ttf havolasini beradi; Vite hammasini dist'ga chiqaradi (~3x ortiqcha).
// Maqsadli brauzerlar (Chrome 111+, Firefox 114+, Safari 16.4+) woff2 ni biladi — woff/ttf manbalarini olib tashlaymiz.
const katexWoff2Only = {
  name: 'katex-woff2-only',
  enforce: 'pre',
  transform(code, id) {
    if (!/katex[/\\]dist[/\\]katex(\.min)?\.css$/.test(id.split('?')[0])) return null;
    return { code: code.replace(/,\s*url\([^)]*\.(?:woff|ttf)\)\s*format\("[^"]+"\)/g, ''), map: null };
  },
};

// Inter variable (latin) — kritik subset: birinchi paint'da kerak bo'ladigan YAGONA shrift fayli. Boshqa subsetlar
// (cyrillic, latin-ext, greek) unicode-range orqali faqat kerak bo'lganda yuklanadi. Fayl nomi hash'li bo'lgani uchun
// <link rel="preload"> build paytida bundle'dan topib yoziladi (dev'da kerak emas).
const preloadInterLatin = {
  name: 'preload-inter-latin',
  transformIndexHtml: {
    order: 'post',
    handler(html, ctx) {
      if (!ctx.bundle) return undefined;
      const file = Object.keys(ctx.bundle).find((name) => /(^|\/)inter-latin-wght-normal-[^/]*\.woff2$/.test(name));
      if (!file) return undefined;
      return [{ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href: `/${file}` }, injectTo: 'head' }];
    },
  },
};

export default defineConfig(({ command, mode }) => {
  // Fail-fast: prod build'da VITE_API_URL majburiy (aks holda ilova 127.0.0.1 ga murojaat qiladigan holda yetkazib berilardi).
  if (command === 'build' && mode === 'production') {
    const env = loadEnv(mode, process.cwd(), 'VITE_');
    if (!env.VITE_API_URL) {
      throw new Error(
        'VITE_API_URL berilmagan: prod build uchun backend API manzilini ko‘rsating (masalan, frontend/.env.production yoki VITE_API_URL=https://api.example.uz/api npm run build).',
      );
    }
  }
  return {
    plugins: [brand(), react(), katexWoff2Only, preloadInterLatin],
    build: {
      // Hujjat: README "Brauzer qo'llab-quvvatlashi". color-mix(), dvh, navigator.locks fallback bilan ishlatiladi.
      target: ['chrome111', 'edge111', 'firefox114', 'safari16.4'],
    },
    server: {
      port: 5173,
      strictPort: true,
    },
    preview: {
      port: 5173,
      strictPort: true,
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/test/setup.js'],
      css: false,
      // 2 yadroli mashinada 28 fayl parallel yurganda alohida 1-2 s lik test 20+ s olgan holat bo'ldi (bir martalik timeout).
      testTimeout: 60000,
    },
  };
});
