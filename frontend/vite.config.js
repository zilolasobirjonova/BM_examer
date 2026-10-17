import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// API manzili: VITE_API_URL orqali (src/api/client.js). Proxy ishlatilmaydi —
// backend'da CORS 5173 port uchun sozlangan, shuning uchun brauzer to'g'ridan-to'g'ri
// http://127.0.0.1:8000/api/ ga murojaat qiladi.
export default defineConfig({
  plugins: [react()],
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
  },
});
