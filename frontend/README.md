# BM Examer — Frontend (Bosqich 3)

React 18 + Vite (JavaScript). Dev server: http://localhost:5173 (port band bo'lsa ishga tushmaydi — `strictPort`).

## Ishga tushirish
```
cd frontend
npm install
copy .env.example .env      # kerak bo'lsa VITE_API_URL ni o'zgartiring
npm run dev                 # backend: cd ../backend; .\venv\Scripts\python.exe manage.py runserver
npm run build | npm run lint | npm test
```

## Qarorlar
- **API ulanishi:** proxy YO'Q. Brauzer `VITE_API_URL` (default `http://127.0.0.1:8000/api`) ga to'g'ridan-to'g'ri murojaat qiladi; backend CORS `localhost:5173` va `127.0.0.1:5173` ga ruxsat bergan. (Vite `localhost` da, ya'ni ::1 da tinglaydi — `http://localhost:5173` dan foydalaning.)
- **Token saqlash:** `localStorage` (`bm_access`, `bm_refresh`), `src/api/tokenStorage.js`. Plyus: yangilashda/tablar orasida sessiya saqlanadi. Minus: XSS bo'lsa token o'qilishi mumkin (xotirada saqlash xavfsizroq, lekin sessiya yo'qoladi; httpOnly cookie backend o'zgarishini talab qiladi). Storage mavjud bo'lmasa xotira zaxirasi ishlaydi.
- **Refresh:** `src/api/client.js`. 401 -> BITTA umumiy refresh -> asl so'rov bir marta qayta yuboriladi. Login/register (`skipAuth`) va refresh so'rovi (alohida interceptor'siz instance) loop yaratmaydi. Refresh 400/401/403 bo'lsa tokenlar o'chiriladi va foydalanuvchi `/login` ga yo'naltiriladi; tarmoq uzilishi/5xx da tokenlar saqlanadi. Backend `ROTATE_REFRESH_TOKENS` yoqmagan (refresh faqat `access` qaytaradi); yoqilsa yangi `refresh` ham saqlanadi.
- **Logout** faqat mijoz tomonda (backend'da blacklist yo'q).
- **Ruxsatsiz rol:** `RoleRoute` redirect emas, 403 sahifasini ko'rsatadi.
- **Tema:** `data-theme` atributi (`bm_theme` localStorage), default dark, tizim sozlamasiga bog'lanmagan. `index.html` dagi inline skript birinchi paint'dan oldin qo'llaydi.
- **MathRenderer:** `$...$` inline, `$$...$$` blok, `\$` literal dollar; KaTeX `trust:false, throwOnError:false`; oddiy matn React orqali escape qilinadi.
- **Timer:** `Date.now()` farqiga asoslangan (`hooks/useCountdown.js`), `expiresAt` + `serverOffsetMs` (serverNow - clientNow) bilan server vaqtiga tuzatiladi.
- Context fayllari `auth-context.js` / `theme-context.js` deb nomlangan: Windows'da `AuthContext.jsx` bilan registrsiz to'qnashmasligi uchun.
