# BM Examer — Frontend (Bosqich 4)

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
- **Refresh (rotation):** `src/api/client.js`. 401 -> BITTA umumiy refresh -> asl so'rov bir marta qayta yuboriladi. Backend `POST /auth/refresh/` har safar `{access, refresh}` (YANGI refresh) qaytaradi, eskisi bekor bo'ladi; ikkalasi ham darhol saqlanadi. Parallel 401 lar bitta promise'ni kutadi (eski refresh bilan ikkinchi so'rov ketmaydi); refresh tugagandan keyin kelgan "kech" 401 yangi access bilan qayta yuboriladi (qo'shimcha refresh yo'q). Login/register/logout (`skipAuth`) va refresh so'rovi (alohida interceptor'siz instance) loop yaratmaydi. Refresh 400/401/403 bo'lsa tokenlar o'chiriladi va foydalanuvchi `/login` ga yo'naltiriladi; tarmoq uzilishi/5xx da tokenlar saqlanadi.
- **Logout:** `AuthContext.logout()` (async) avval `POST /auth/logout/ {refresh}` ni chaqiradi (Authorization'siz — access muddati o'tgan bo'lsa ham ishlaydi; timeout 4s), keyin tokenlarni tozalaydi va `user=null`. Server xatosi (4xx/5xx), tarmoq uzilishi yoki timeout e'tiborga olinmaydi — foydalanuvchi har holda chiqadi (minus: server tomonda token bekor bo'lmay qolishi mumkin; plyus: foydalanuvchi hech qachon "osilib" qolmaydi). Boshqa tabda chiqilsa shu tab ham chiqadi.
- **Parolni o'zgartirish:** `changePassword()` javobi `{detail, access, refresh}`; yangi juftlik `tokenStorage` ga darhol yoziladi (backend eskilarini bekor qiladi). Hozircha parol sahifasi yo'q — faqat API funksiyasi.
- **429 (throttle):** backend `{detail, code:"throttled"}` + `Retry-After`. `extractApiError`/`parseApiError` o'zbekcha xabar qaytaradi: "Juda ko'p urinish. N soniyadan keyin qayta urinib ko'ring." (Retry-After soniya yoki HTTP sana; bo'lmasa — "Juda ko'p urinish. Birozdan keyin qayta urinib ko'ring."). `parsed.retryAfter` ham beriladi. Login va Register shu xabarni `role="alert"` bilan ko'rsatadi. QAROR: tugma Retry-After davomida O'CHIRILMAYDI — chegarani server majburlaydi, mijoz taymeri murakkablik va ekran o'quvchilar uchun shovqin qo'shadi; kerak bo'lsa `parsed.retryAfter` asosida keyin qo'shish oson.
- **Ruxsatsiz rol:** `RoleRoute` redirect emas, 403 sahifasini ko'rsatadi.
- **Tema:** `data-theme` atributi (`bm_theme` localStorage), default dark, tizim sozlamasiga bog'lanmagan. `index.html` dagi inline skript birinchi paint'dan oldin qo'llaydi.
- **MathRenderer:** `$...$` inline, `$$...$$` blok, `\$` literal dollar; KaTeX `trust:false, throwOnError:false`; oddiy matn React orqali escape qilinadi.
- **Timer:** `Date.now()` farqiga asoslangan (`hooks/useCountdown.js`), `expiresAt` + `serverOffsetMs` (serverNow - clientNow) bilan server vaqtiga tuzatiladi.
- Context fayllari `auth-context.js` / `theme-context.js` deb nomlangan: Windows'da `AuthContext.jsx` bilan registrsiz to'qnashmasligi uchun.

## A11y (axe-core 4.11.1)
- **Brauzer audit** (Vite dev, `axe.run`, wcag2a/2aa/21a/21aa/22aa + best-practice): `/login`, `/register`, `/nonexistent` — dark va light, 1280px va 375px, shuningdek bo'sh yuborilgan (xato) holati. Natija: 0 violation. Fon gradient bo'lgani uchun axe kontrastni "incomplete" qiladi; shu sababli audit paytida fon qo'lda eng yomon yaxlit rangga almashtirilgan (gradient tugmalar `#2563eb` ga). `.status-page__code` (gradient matn, 112px) qo'lda hisoblangan: >=3:1.
- **Avtomatik testlar:** `src/test/a11y.test.jsx` (axe-core + jsdom): Login, Register, 404, AppLayout (Navbar/Sidebar/Footer, 3 rol), ochiq foydalanuvchi menyusi, ochiq mobil drawer, Modal. jsdom'da `color-contrast` ISHLAMAYDI (u o'chirilgan) — kontrast faqat brauzerda tekshiriladi. Dashboard sahifalari backend'siz brauzerda tekshirilmagan.
- **Qo'lda topilgan kontrast kamchiliklari (axe ushlamaydi):** `--text-faint` AA dan past edi (dark 3.9-4.4, light 2.8-3.5) — placeholder va Footer'da ishlatiladi; `Input`/role tanlash chegarasi 1.3-1.45:1 edi (WCAG 1.4.11 uchun 3:1) — yangi `--control-border` tokeni; input fokus chegarasi `--primary-text` ga o'zgartirildi.
- Cheklov: `Modal` `title` siz ishlatilmasin (`aria-dialog-name`), test shuni qayd etadi.

## Bosqich 4: Admin panel + Profil

**Marshrutlar** (hammasi `ProtectedRoute` + `AppLayout` ichida, admin yo'llari `RoleRoute` bilan — teacher/student 403 ko'radi, API chaqirilmaydi): `/admin` (dashboard + statistika), `/admin/users`, `/admin/subjects`, `/admin/tests`, `/admin/tests/:id` (faqat o'qish), `/profile` (barcha rollar; Navbar menyusida "Profil"). Admin sahifalari va Profil `React.lazy` bilan yuklanadi (recharts asosiy bundle'ga kirmaydi).

**Qarorlar**
- **Tizim statistikasi** alohida sahifa emas, `/admin` dashboard ichida (KPI kartalar + 4 grafik). Sidebar'dagi "Statistika" o'chirildi (bitta ma'lumot — ikki joy bo'lmasin).
- **So'rovlar:** `hooks/useAsync` — `AbortController` (cleanup'da abort) + natija faqat hozirgi so'rov identifikatoriga mos bo'lsa qabul qilinadi (eski javob yangisini bosmaydi). Yuklanayotganda eski ma'lumot saqlanadi (jadval miltillamaydi). Xato `parseApiError` bilan (status/code/fieldErrors). `src/api/{users,subjects,tests,results}.js` — `(params, {signal})`.
- **Filtr/sahifa holati** komponent state'ida (URL'da emas): oddiyroq; minus — tafsilotdan qaytganda filtrlar tiklanmaydi. Har qanday filtr o'zgarsa 1-sahifaga qaytadi; mavjud bo'lmagan sahifa (404) "Qayta urinish" bilan 1-sahifaga qaytaradi; oxirgi sahifadagi yagona yozuv o'chirilsa oldingi sahifaga o'tadi.
- **Jadval** (`DataTable`): mobil/tor ekranda sahifa emas, jadvalning o'zi gorizontal scroll bo'ladi (`role=region` + `tabindex=0` + nom — klaviatura bilan scroll). `aria-sort` sortable ustunlarda; sarlavha — `<button>`. Sabab: kartalarga aylantirish tartiblash tugmalarini yo'qotardi.
- **Grafiklar** (`components/charts`, Recharts 3.10.1 — aniq versiya): `<figure>/<figcaption>`, grafik `role=img` + `aria-label` (barcha qiymatlar matnda), "Jadval ko'rinishi" tugmasi (`aria-pressed`), legendda nom+qiymat+foiz (rangga tayanmaydi), ranglar CSS tokenlari `--chart-1..6` (dark/light alohida, >=3:1), `prefers-reduced-motion` da animatsiya o'chiq, `accessibilityLayer={false}` va `Pie rootTabIndex={-1}` (aks holda grafik ichida ortiqcha Tab to'xtash joyi paydo bo'ladi — brauzer axe'si `aria-hidden-focus` topgan).
- **O'chirish:** foydalanuvchini o'chirish oynasi CASCADE oqibatini aytadi; o'zi uchun "O'chirish" tugmasi `disabled`, o'z roli/faolligi formada `disabled` va payload'ga kirmaydi. Fan o'chirishda 409 `subject_in_use` xabari oyna ichida (`role=alert`).
- **Profil:** avatar tur/hajmi (JPEG/PNG/GIF/WEBP, 5 MB) yuklashdan oldin tekshiriladi (`utils/avatar.js`); fayl bo'lsa `multipart`, bo'lmasa JSON. "Rasmni olib tashlash" — `{avatar: null}`. Parol o'zgarganda `changePassword` yangi tokenlarni saqlaydi (eski refresh 401 — brauzerda tekshirilgan). `AuthContext.setUser` bilan Navbar yangilanadi.
- **Modal:** boshlang'ich fokus endi tanadagi birinchi forma maydoniga (`[data-autofocus]` ustuvor); `<header>/<footer>` o'rniga `<div>` (dialog ichida `banner`/`contentinfo` landmark paydo bo'lib, axe `landmark-no-duplicate-*` berardi).
- **Danger tugma:** oq matn dark temada `--danger` (#ef4444) da 3.76:1 edi — yangi `--danger-solid` (#dc2626, 4.83:1).

**Qayta ishlatiladigan komponentlar** (`components/common`): Avatar, Badge, Checkbox, ConfirmModal, DataTable, EmptyState, ErrorState, PageHeader, Pagination, SearchInput (debounce 300ms), Select, Skeleton, StatCard, Textarea. Test yordamchilari: `src/test/renderPage.jsx` (`renderPage`, `deferred`, `apiError`, `page`).

**Testlar:** `jsdom` da `ResizeObserver` stub (`setup.js`); admin sahifalari lazy bo'lgani uchun `routing`/`a11y` testlarida birinchi yuklashga uzunroq `findBy` timeout, global `testTimeout` 20s.

**Brauzer a11y (axe 4.11.1, dark+light, 1024 va 375px):** `/admin`, `/admin/users`, `/admin/subjects`, `/admin/tests`, `/admin/tests/:id`, `/profile`, shuningdek tahrirlash/o'chirish/fan-formasi modallari — 0 violation. Gradient/shaffof fon sababli `color-contrast` axe'da "incomplete" bo'ladi, shuning uchun alohida qo'lda hisoblash skripti ishlatilgan: har matn elementi uchun rang eng yomon fon (dark #2a3a8a, light #cfd5f5) ustiga qo'yilib, gradient tugmalar uchun ikkala chegara rang (#2563eb, #7c3aed) bilan solishtirilgan (>=4.5:1, katta matn >=3:1). Bu usul topgan kamchilik: `btn--danger` (yuqorida). Cheklov: skript yaqinlashtirish (haqiqiy piksel emas).