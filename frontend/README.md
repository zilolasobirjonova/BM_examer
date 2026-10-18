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
Prod build: `VITE_API_URL=https://api.example.uz/api npm run build` — `VITE_API_URL` MAJBURIY (berilmasa build xato bilan to'xtaydi, `vite.config.js`; runtime'da `client.js` ham tekshiradi). Dev/test'da default `http://127.0.0.1:8000/api`.

## Qarorlar
- **API ulanishi:** proxy YO'Q. Brauzer `VITE_API_URL` (default `http://127.0.0.1:8000/api`) ga to'g'ridan-to'g'ri murojaat qiladi; backend CORS `localhost:5173` va `127.0.0.1:5173` ga ruxsat bergan. (Vite `localhost` da, ya'ni ::1 da tinglaydi — `http://localhost:5173` dan foydalaning.)
- **Token saqlash:** `localStorage` (`bm_access`, `bm_refresh`), `src/api/tokenStorage.js`. Plyus: yangilashda/tablar orasida sessiya saqlanadi. Minus: XSS bo'lsa token o'qilishi mumkin (xotirada saqlash xavfsizroq, lekin sessiya yo'qoladi; httpOnly cookie backend o'zgarishini talab qiladi). Storage mavjud bo'lmasa xotira zaxirasi ishlaydi.
- **Refresh (rotation):** `src/api/client.js`. 401 -> BITTA umumiy refresh -> asl so'rov bir marta qayta yuboriladi. Backend `POST /auth/refresh/` har safar `{access, refresh}` (YANGI refresh) qaytaradi, eskisi bekor bo'ladi; ikkalasi ham darhol saqlanadi. **Tablararo (bir nechta tab):** refresh `navigator.locks.request('bm-refresh', …)` ichida bajariladi (yo'q brauzerda faqat tab ichidagi himoya); lock ichida refresh token QAYTA o'qiladi — boshqa tab allaqachon yangilagan bo'lsa refresh yuborilmaydi, yangi access bilan qayta uriladi. Refresh 400/401/403 bo'lsa va saqlangan refresh yuborilganidan FARQ qilsa (boshqa tab yangilagan) tokenlar tozalanmaydi, so'rov yangi token bilan qayta yuboriladi. `tokenStorage` `epoch` hisoblagichi (logout/clear da oshadi): refresh boshlangandagi epoch o'zgargan bo'lsa natija YOZILMAYDI (logout paytida yo'ldagi refresh sessiyani tiriltirmaydi). `storage` hodisasi (`bm_access`/`bm_refresh`, `key===null` ham): xotira zaxirasi yangilanadi va foydalanuvchi qayta yuklanadi (boshqa akkaunt/rotation); token yo'q bo'lsa — chiqish. Storage ishlasa u manba haqiqati (boshqa tab chiqsa xotira nusxasi "zombi" sessiya bermaydi). Cheklov: refresh bir vaqtda bir tabda ketadi, lekin lock'siz brauzerlarda ikki tab bir vaqtda refresh qilsa ikkinchisi 401 oladi va yuqoridagi "tokenlar farq qilsa" qoidasi bilan tiklanadi.
- **Refresh (davomi):** Parallel 401 lar bitta promise'ni kutadi (eski refresh bilan ikkinchi so'rov ketmaydi); refresh tugagandan keyin kelgan "kech" 401 yangi access bilan qayta yuboriladi (qo'shimcha refresh yo'q). Login/register/logout (`skipAuth`) va refresh so'rovi (alohida interceptor'siz instance) loop yaratmaydi. Refresh 400/401/403 bo'lsa tokenlar o'chiriladi va foydalanuvchi `/login` ga yo'naltiriladi; tarmoq uzilishi/5xx da tokenlar saqlanadi.
- **Logout:** `AuthContext.logout()` (async) avval `POST /auth/logout/ {refresh}` ni chaqiradi (Authorization'siz — access muddati o'tgan bo'lsa ham ishlaydi; timeout 4s), keyin tokenlarni tozalaydi va `user=null`. Server xatosi (4xx/5xx), tarmoq uzilishi yoki timeout e'tiborga olinmaydi — foydalanuvchi har holda chiqadi (minus: server tomonda token bekor bo'lmay qolishi mumkin; plyus: foydalanuvchi hech qachon "osilib" qolmaydi). Boshqa tabda chiqilsa shu tab ham chiqadi.
- **Parolni o'zgartirish:** `changePassword()` javobi `{detail, access, refresh}`; yangi juftlik `tokenStorage` ga darhol yoziladi (backend eskilarini bekor qiladi). Profil sahifasida parol almashtirish formasi bor.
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
- **O'chirish:** foydalanuvchini o'chirish oynasi (Bosqich 4.2 dan: CASCADE yo'q, testi/natijasi borni o'chirib bo'lmaydi — "nofaol qiling", 409 `user_has_data`); o'zi uchun "O'chirish" tugmasi `disabled`, o'z roli/faolligi formada `disabled` va payload'ga kirmaydi. Fan o'chirishda 409 `subject_in_use` xabari oyna ichida (`role=alert`).
- **Profil:** avatar tur/hajmi (JPEG/PNG/GIF/WEBP, 5 MB) yuklashdan oldin tekshiriladi (`utils/avatar.js`); fayl bo'lsa `multipart`, bo'lmasa JSON. "Rasmni olib tashlash" — `{avatar: null}`. Parol o'zgarganda `changePassword` yangi tokenlarni saqlaydi (eski refresh 401 — brauzerda tekshirilgan). `AuthContext.setUser` bilan Navbar yangilanadi.
- **Modal:** boshlang'ich fokus endi tanadagi birinchi forma maydoniga (`[data-autofocus]` ustuvor); `<header>/<footer>` o'rniga `<div>` (dialog ichida `banner`/`contentinfo` landmark paydo bo'lib, axe `landmark-no-duplicate-*` berardi).
- **Danger tugma:** oq matn dark temada `--danger` (#ef4444) da 3.76:1 edi — yangi `--danger-solid` (#dc2626, 4.83:1).

**Qayta ishlatiladigan komponentlar** (`components/common`): Avatar, Badge, Checkbox, ConfirmModal, DataTable, EmptyState, ErrorState, PageHeader, Pagination, SearchInput (debounce 300ms), Select, Skeleton, StatCard, Textarea. Test yordamchilari: `src/test/renderPage.jsx` (`renderPage`, `deferred`, `apiError`, `page`).

**Testlar:** `jsdom` da `ResizeObserver` stub (`setup.js`); admin sahifalari lazy bo'lgani uchun `routing`/`a11y` testlarida birinchi yuklashga uzunroq `findBy` timeout, global `testTimeout` 60 s (`vite.config.js`), RTL `asyncUtilTimeout` 5 s (`setup.js`; standart 1 s yuklangan 2 yadroli mashinada yetmagan). To'liq `npm test` ~6 daqiqa (2 yadro, jsdom + axe).

**Brauzer a11y (axe 4.11.1, dark+light, 1024 va 375px):** `/admin`, `/admin/users`, `/admin/subjects`, `/admin/tests`, `/admin/tests/:id`, `/profile`, shuningdek tahrirlash/o'chirish/fan-formasi modallari — 0 violation. Gradient/shaffof fon sababli `color-contrast` axe'da "incomplete" bo'ladi, shuning uchun alohida qo'lda hisoblash skripti ishlatilgan: har matn elementi uchun rang eng yomon fon (dark #2a3a8a, light #cfd5f5) ustiga qo'yilib, gradient tugmalar uchun ikkala chegara rang (#2563eb, #7c3aed) bilan solishtirilgan (>=4.5:1, katta matn >=3:1). Bu usul topgan kamchilik: `btn--danger` (yuqorida). Cheklov: skript yaqinlashtirish (haqiqiy piksel emas).

## Bosqich 4.1 (mustaqil audit tuzatishlari)

- **Mobil jadval (≤640px):** qaror — kartaga aylantirish EMAS (tartiblash `aria-sort`/sarlavha tugmalarini yo'qotardi), balki amal ustuni (`hideHeader`) <=640px da `position: sticky; right: 0` + chap soya (kengroq ekranda yopishmaydi, 4.2 ga qarang): gorizontal scroll bo'lsa ham "Tahrirlash/O'chirish" doim ko'rinadi va bosiladi. Brauzerda 375px da tekshirilgan (sahifa gorizontal scrolli yo'q).
- **Modal:** modul darajasidagi stek — Esc va Tab-trap faqat eng yuqori modalga; fokus/body-lock effekti faqat `open` ga bog'liq (`closeOnEsc`/`onClose` ref orqali). Yopilganda fokus ochgan elementga, u DOM'da yo'q bo'lsa `[data-focus-fallback]` (DataTable scroll hududi) yoki `<main>` ga. `ConfirmModal`: yuklanayotganda fokus matn blokida, xato chiqsa tasdiqlash tugmasida.
- **Navbar menyusi:** ARIA `menu` EMAS, disclosure naqshi (`aria-expanded` + `aria-controls`, oddiy link/button). Esc yopadi va fokusni trigger'ga qaytaradi; tashqari click/Tab ham yopadi. "Chiqish" — loading + qayta bosishdan himoya.
- **Marshrut almashganda** fokus `main` ga ko'chadi (birinchi yuklashda va faqat query o'zgarganda emas). Noma'lum rol: redirect sikli o'rniga "Rol aniqlanmadi" sahifasi. Ilova ishga tushishida tarmoq/5xx: 2 marta avto-retry, keyin "Serverga ulanib bo'lmadi" + "Qayta urinish" (tokenlar saqlanadi, /login ga tushmaydi).
- **KaTeX:** `maxSize: 10`, `minRuleThickness`, `maxExpand: 1000`; bitta formula > 2000 belgi — formulasiz oddiy matn; matnda 200 tagacha formula; formula qidiriladigan matn 20000 belgigacha. `MathRenderer` `common` barrel'dan chiqarilgan (KaTeX faqat `AdminTestDetail` chunk'ida). Shrift: faqat woff2 (`vite.config.js` plagini `katex.min.css` dan woff/ttf ni olib tashlaydi). `parseMath`: juft backslash (`\$`) escape emas.
- **Shrift:** `@fontsource-variable/inter` (self-host, `main.jsx`), Google Fonts yo'q. Mavzu skripti `public/theme-init.js` (CSP uchun inline emas; sinxron, flash yo'q). Build'da barcha Inter subsetlari fayl sifatida chiqadi, brauzer faqat kerakli `unicode-range` ni yuklaydi.
- **Timeout:** oddiy so'rov 20 s, avatar/FormData yuklash 120 s.
- **CSS:** `color-mix()` oldidan `rgb(var(--x-rgb) / n%)` fallback; `100vh` dan keyin `100dvh`; `.card:hover` ko'tarilishi faqat `a.card`/`.card--link`; ≤640px da `background-attachment: scroll` va kartalarda `backdrop-filter` o'chiq (navbar zich fon).
- **Lint:** `eslint-plugin-jsx-a11y` (recommended), `eqeqeq` (`null` ruxsat), `react/no-danger` (faqat MathRenderer'dagi bitta joy `eslint-disable` bilan).

## Brauzer qo'llab-quvvatlashi
Vite `build.target`: Chrome/Edge 111+, Firefox 114+, Safari 16.4+. Eski brauzerlarda (masalan, Chrome ≤110, Safari 15) ilova to'g'ri yig'ilmaydi/ishlamasligi mumkin: ularga `build.target` ni pasaytirish (yoki `@vitejs/plugin-legacy`) kerak. `color-mix()` va `dvh` uchun fallback bor, `navigator.locks` bo'lmasa tablararo himoya o'chadi (yuqorida).

## Deploy: tavsiya etilgan xavfsizlik sarlavhalari
Statik hosting (nginx/Caddy) javoblariga qo'shing (`<API>`, `<backend>` — haqiqiy backend origin):
```
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: <backend>; font-src 'self'; connect-src 'self' <API>; frame-ancestors 'none'; base-uri 'self'; form-action 'self'
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
```
`frame-ancestors 'none'` (clickjacking) faqat HTTP sarlavhasi sifatida ishlaydi (`<meta>` da emas). `script-src 'self'` — inline skript yo'q (mavzu skripti `theme-init.js`). `style-src 'unsafe-inline'` kerak: React `style=` atributlari va recharts. Rasmlar backend `media/` dan (`img-src <backend>`). SPA uchun barcha yo'llar `index.html` ga qaytarilsin (`try_files $uri /index.html`).


## Bosqich 4.2: backend audit tuzatishlariga moslash

**Backend kontrakti (frontend tomoni):**
- `POST /auth/register/` — `role='teacher'` yuborilsa akkaunt `student` bo'ladi va `teacher_request='pending'` (javobda bor). Profil, login `user` va `/users/` javoblarida o'qish uchun `teacher_request` (`''` | `'pending'` | `'rejected'`). `POST /auth/request-teacher/` (faqat student; 409 `already_requested`). Admin: `GET /users/?teacher_request=pending`, `POST /users/{id}/approve-teacher/` va `/reject-teacher/` (409 `no_pending_request`), `/users/stats/` da `pending_teacher_requests`. API: `src/api/{auth,users}.js`.
- `DELETE /users/{id}/`: 409 `user_has_data` (testi/banki/urinishi bor — "nofaol qiling"), 409 `last_admin` (oxirgi faol admin: o'chirish, nofaol qilish, rolini tushirish), 400 `cannot_delete_self`. Endi CASCADE yo'q.
- Student natija javoblari (`answers_locked`, `reveal_condition`, `configured_show_results`), reyting maskalash (`is_me` to'liq), fan ruxsatlari (POST admin+teacher; PUT/PATCH/DELETE faqat admin), tugagan testda 409 `test_not_active` — kontrakt `src/api/results.js` / `subjects.js` izohlarida; UI Bosqich 5-6 da (hozir yo'q).
- Xato xabarlari backend'dan o'zbekcha keladi; `extractApiError` ularni O'ZGARTIRMAYDI. Istisno (bitta joyda): login `no_active_account` -> "Login yoki parol noto'g'ri." (UI yorlig'i "Login"), matndagi texnik "(is_active=false)" olib tashlanadi. Kod bo'yicha qo'shimcha yo'l-yo'riq `parseApiError().hint` da (`CODE_HINTS`).

**UI qarorlari:**
- **Register:** rol "O'quvchi" yoki "O'qituvchi bo'lish uchun so'rov yuborish"; tanlansa tushuntirish ("Dastlab o'quvchi sifatida kirasiz; admin tasdiqlagach o'qituvchi bo'lasiz"). Avto-logindan keyin `/student` va so'rov yuborilgani haqida 8 s toast.
- **Profil:** student uchun "O'qituvchi bo'lish" bloki (`''` -> so'rash tugmasi + ConfirmModal; `pending` -> "Kutilmoqda" badge, tugma yo'q; `rejected` -> "Qayta so'rash"). 409 `already_requested` xato emas: profil serverdan yangilanadi va muloyim xabar chiqadi. Teacher/admin ko'rmaydi. Forma `key={user.id}`: boshqa tab akkaunt almashtirsa eski qiymatlar qolmaydi (brauzerda topilgan xato).
- **AdminUsers:** filtr "So'rov: kutilmoqda/rad etilgan", Rol ustunida so'rov badge'i, pending qatorda "Tasdiqlash"/"Rad etish" (ConfirmModal; 409 `no_pending_request` dialogda + ro'yxat yangilanadi), tahrirlash modalida so'rov holati (faqat ko'rish), `last_admin` banner'da. O'chirish oynasi: CASCADE ogohlantirishi o'rniga "nofaol qiling"; 409 `user_has_data` dialogda va "Nofaol qilish" tugmasi (`PUT {is_active:false}`).
- **Dashboard:** `pending_teacher_requests > 0` bo'lsa e'tiborli (`stat-card--attention`) havola-karta -> `/admin/users?teacher_request=pending`.
- **Filtrlar URL query'da** (`hooks/useUrlFilters.js`, AdminUsers/AdminTests/AdminSubjects): `?search=&role=&active=&teacher_request=&ordering=&page=&page_size=`; standart qiymatlar URL'ga yozilmaydi, yaroqsiz `page`/`page_size` standartga tushadi; orqaga/oldinga/yangilash filtrlarni tiklaydi (`SearchInput` `value` prop bilan URL'ga moslashadi). Har filtr o'zgarishi tarix yozuvi qo'shadi (minus: qidiruvda ko'p yozuv; plyus: "orqaga" ishlaydi).
- **Amal ustuni:** sticky faqat <=640px (kengroq ekranda u o'rta ustunlarni, masalan rol/so'rov badge'ini yopib qo'yardi); `.row-actions` 4 tugmada 2x2 bo'lib joylashadi.
- Ilova ishga tushishida tarmoq xatosi: Windows'da "connection refused" har urinishda ~2 s oladi, shuning uchun "Serverga ulanib bo'lmadi" holati ~10 s dan keyin chiqadi (3 urinish + 0.5/1.5 s pauza).
