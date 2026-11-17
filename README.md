# BM Examer — onlayn test (imtihon) platformasi

O'quvchilardan onlayn test olish uchun to'liq (fullstack) ilova: o'qituvchi test va savollarni yaratadi, o'quvchi **test kodi** bilan kirib, **server taymeri** ostida yechadi, natija avtomatik hisoblanadi. Admin foydalanuvchilar, fanlar va tizim statistikasini boshqaradi.

- **Backend:** Django 5 + Django REST Framework, JWT (simplejwt), SQLite
- **Frontend:** React 18 + Vite (JavaScript), React Router, Axios, Recharts, KaTeX
- **Til:** interfeys o'zbekcha; tema Yorug' / Qorong'i (birinchi kirishda qurilma sozlamasidan, keyin tanlov saqlanadi), sayt nomi va logotipni o'zgartirish mumkin ("Brendni o'zgartirish"), mobil/planshet/desktop uchun moslashuvchan

> Batafsil texnik hujjatlar: [`backend/README.md`](backend/README.md) (API, throttling, JWT, prod checklist) va [`frontend/README.md`](frontend/README.md) (qarorlar, a11y, bosqichma-bosqich o'zgarishlar, deploy sarlavhalari). Reja: [`development_plan.md`](development_plan.md).

## Mundarija

1. [Imkoniyatlar](#imkoniyatlar)
2. [Asosiy oqimlar](#asosiy-oqimlar)
3. [Arxitektura](#arxitektura)
4. [Texnologiyalar](#texnologiyalar)
5. [Talablar](#talablar)
6. [Tez boshlash](#tez-boshlash)
7. [Muhit o'zgaruvchilari](#muhit-ozgaruvchilari)
8. [Testlar, lint, build](#testlar-lint-build)
9. [Loyiha tuzilmasi](#loyiha-tuzilmasi)
10. [Deploy](#deploy)
11. [Xavfsizlik eslatmalari](#xavfsizlik-eslatmalari)
12. [Brendni o'zgartirish](#brendni-ozgartirish)
13. [GitHub'ga yuklash](#githubga-yuklash)
14. [Ma'lum cheklovlar](#malum-cheklovlar)
15. [Litsenziya](#litsenziya)

## Imkoniyatlar

### O'quvchi (`student`)
- Ro'yxatdan o'tish, kirish, profil (avatar, parol almashtirish).
- Faol testlar ro'yxati (qidiruv, fan/qiyinlik filtri) va **kod bilan kirish** (`BM-XXXXXX`).
- Test yechish: server taymeri (yangilashda ham to'g'ri qoladi), **avto-saqlash** (tarmoq uzilsa mahalliy nusxa va qayta urinish), savol navigatori, "keyinroq ko'raman" belgisi, formulalar (KaTeX), rasmli savollar, tab/oyna almashtirishni hisoblash, ixtiyoriy **to'liq ekran** talabi, sahifadan tasodifan chiqishdan himoya.
- Natijalar tarixi, progress grafigi, har urinish tahlili (to'g'ri javoblar qulfi qoidasi bilan), test reytingi (boshqalarning ismi maskalangan).
- Bildirishnomalar (qo'ng'iroqcha, panel, alohida sahifa); a'zo bo'lgan sinflarim, sinfga tayinlangan testlar.
- Bitta urinish — bitta qurilma: boshqa qurilmada davom ettirilsa eskisi bloklanadi; imtihonda ixtiyoriy ovozli ogohlantirish (vaqt tugayapti).

### O'qituvchi (`teacher`)
- Dashboard: KPI va grafiklar (testlar holati, ball taqsimoti, o'rtacha natijalar).
- Test yaratish/tahrirlash (fan, davomiylik, qiyinlik, urinishlar soni, aralashtirish, natijani ko'rsatish darajasi, to'liq ekran talabi), holat boshqaruvi: **draft -> active -> completed**.
- Savollar: bitta tanlov, ko'p tanlov, rost/yolg'on; formula (`$...$`), rasm; **Excel va Word (.docx) import** (shablon bilan; Word format: `1. Savol [2 ball] [qiyin]`, `A) ...`, `Javob: B` / `Javob: A, C` / `Javob: Rost`, `$formula$`; eksport qilingan Word fayl qayta import qilinadi; Word tenglamalari (OMML) avtomatik `$LaTeX$` ga, savoldagi rasm savolga o'tadi; **javoblarsiz fayl ham yuklanadi** — yuklagach "Javoblar kaliti" (titul) oynasi ochilib, to'g'ri javoblar bir so'rovda belgilanadi); javobsiz importda ball avtomatik (1-10: 1.2, 11-20: 1.8, 21+: 2 — 30 savolda 50), oynada har savol balli va "Ball taqsimoti" paneli orqali o'zgartiriladi, Excel/Word eksport.
- **Savol banklari** va bankdan testga savol qo'shish.
- Natijalar: reyting jadvali, urinish tafsiloti, tab almashtirishlar; PDF/Excel eksport.
- O'quvchilarga bildirishnoma avtomatik (test yakunlanganda natijalar ochiladi).
- **Sinflar:** sinf yaratish, o'quvchi qo'shish/olib tashlash, testni sinflarga tayinlash (faqat o'sha sinf ko'radi), natijalarda sinf filtri va sinf bo'yicha taqqoslash.
- **Savollar tahlili** (qaysi savol qiyin — xato foizi), savollarni tartiblash va testni nusxalash.
- **Ommaviy o'quvchi yaratish** (Excel/JSON, <= 100 qator/so'rov, vaqtinchalik parollar), bitta o'quvchi yaratish, o'quvchi parolini tiklash (vaqtinchalik parol); natijalarda "qurilma almashtirish" signali; boshlang'ich yo'riqnoma (onboarding).

### Admin (`admin`)
- Foydalanuvchilar: qidiruv, filtr, tahrirlash, faol/nofaol, o'chirish (ma'lumoti bor foydalanuvchini o'chirib bo'lmaydi — nofaol qilinadi; oxirgi admin himoyalangan).
- **O'qituvchi so'rovlarini** tasdiqlash/rad etish.
- Fanlar boshqaruvi, barcha testlarni ko'rish (faqat o'qish), tizim statistikasi (grafiklar), barcha sinflar.
- Foydalanuvchi yaratish, parolni tiklash (vaqtinchalik parol -> foydalanuvchi birinchi kirishda parolni majburan almashtiradi), ommaviy import.

### Hammasiga
- Tema: **Yorug' / Qorong'i** (bitta tugma: Navbar, kirish sahifalari va Profil'da); birinchi kirishda tizim sozlamasidan olinadi, keyin tanlov saqlanadi.

## Asosiy oqimlar

**Ro'yxatdan o'tish va o'qituvchi roli.** Ommaviy ro'yxatdan o'tishda "o'qituvchi bo'lish" tanlansa ham akkaunt **o'quvchi** sifatida yaratiladi va `teacher_request = pending` qo'yiladi (rolni o'zi tanlash xavfsiz emas). Admin so'rovni tasdiqlasa (`role = teacher`) yoki rad etsa (`rejected`) — foydalanuvchiga bildirishnoma boradi; frontend rol o'zgarganini aniqlab bosh sahifani yangilaydi. O'quvchi keyinroq ham profilidan so'rov yuborishi mumkin.

**Test hayot sikli.** O'qituvchi test yaratadi (`draft`, kod avtomatik `BM-XXXXXX`) -> savollar qo'shadi -> aktivlashtiradi (`active`: sozlamalar va savollar qulflanadi) -> o'quvchilar kod bilan kirib yechadi -> o'qituvchi yakunlaydi (`completed`: ochiq urinishlar hisoblab yopiladi). `max_attempts = 0` — cheksiz urinish.

**Yechish va natija.** `start` urinish ochadi (qayta chaqirilsa — davom ettirish), javoblar bittalab `save-answer` bilan saqlanadi, `submit` yakunlaydi. Vaqt tugasa javoblar avtomatik topshiriladi; vaqti o'tib qaytib kirmaganlarning ochiq urinishlarini `close_expired_attempts` buyrug'i (cron) yoki natija ko'rinishlari yopadi.

**Javoblar qulfi qoidasi.** O'quvchi to'g'ri javoblarni (`correct_answers` / `detailed`) faqat test **yakunlangandan keyin** yoki o'zi **urinishlar limitini tugatgandan keyin** ko'radi; aks holda faqat ball (`score_only`, `answers_locked: true`). O'qituvchi/admin doim to'liq ko'radi.

**Bildirishnomalar.** Turlari: o'qituvchi so'rovi tasdiqlandi/rad etildi, test natijalari ochildi, testga tayinlandi (`test_assigned`), sinfga qo'shildi (`class_added`). Frontend har 60 soniyada (tab ko'rinib turganda; xatoda backoff bilan) arzon `GET /notifications/unread-count/` ni so'raydi; ro'yxat (`GET /notifications/`) javobida ham `unread_count` keladi va panel/sahifa ochilganda nishon undan yangilanadi. Imtihon sahifasida polling va toast yo'q.

**To'liq ekran.** O'qituvchi testda "to'liq ekranda yechish talab qilinadi"ni yoqsa, o'quvchi to'liq ekrandan chiqqanda test bloklovchi ogohlantirish bilan to'xtatiladi (taymer to'xtamaydi) va chiqish tab-almashtirish hisobiga qo'shiladi.

## Arxitektura

```
  Brauzer (React SPA, Vite build)               Reverse proxy (nginx/Caddy)          Django (gunicorn/runserver)
 ┌───────────────────────────────┐            ┌──────────────────────────┐        ┌───────────────────────────────┐
 │ Pages (admin/teacher/student) │  statik    │ / -> frontend/dist       │  /api/ │ config/ (settings, urls)      │
 │ Context: Auth, Theme, Notif.  │ ◄───────── │   (try_files -> index)   │ ─────► │ apps/accounts      (auth,     │
 │ api/ (Axios + JWT refresh)    │            │ /media/ -> backend/media │        │                  users, JWT)  │
 │ hooks/ (autosave, countdown…) │  /api/*    │ /static/ -> staticfiles  │        │ apps/subjects                 │
 └──────────────┬────────────────┘ ──────────►└──────────────────────────┘        │ apps/tests_app (testlar,      │
                │ VITE_API_URL (brauzer API'ga to'g'ridan-to'g'ri yoki proxy orqali)│                savollar)     │
                └──────────────────────────────────────────────────────────────────►│ apps/question_bank            │
                                                                                     │ apps/results   (urinish,      │
                                                                                     │                natija, export)│
                                                                                     │ apps/notifications            │
                                                                                     └──────────────┬────────────────┘
                                                                                                    │ ORM
                                                                                          SQLite (db.sqlite3) + media/
```

Frontend va backend alohida deploy qilinadi: frontend — statik fayllar, backend — REST API (`/api/...`). Autentifikatsiya JWT (access 60 daqiqa, refresh 7 kun, rotation + blacklist).

## Texnologiyalar

| Qatlam | Texnologiyalar |
|---|---|
| Backend | Python, Django 5.2, Django REST Framework 3.18, simplejwt, django-filter, django-cors-headers, Pillow, openpyxl (Excel), python-docx (Word), ReportLab (PDF) |
| Frontend | React 18, Vite 8, React Router 7, Axios, Recharts 3, KaTeX, React Icons, React Hot Toast, `@fontsource-variable/inter` (self-host) |
| Sifat | Vitest + Testing Library + jsdom, axe-core (a11y), ESLint (jsx-a11y), Ruff (backend) |
| DB | SQLite (dev); prod uchun PostgreSQL tavsiya etiladi |

## Talablar

- **Python 3.11+** (3.14 da ishlagan va sinalgan)
- **Node.js 20+** (24 da ishlagan) va npm
- Git

## Tez boshlash

### 1. Backend

**Windows PowerShell:**

```powershell
cd backend
python -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements-dev.txt   # runtime + ruff (faqat runtime: requirements.txt)
.\venv\Scripts\python.exe manage.py migrate
```

**Linux/macOS:**

```bash
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements-dev.txt
python manage.py migrate
```

**Birinchi admin yaratish.** MUHIM: `createsuperuser` yaratgan foydalanuvchining `role` maydoni default'da `student` bo'ladi, shuning uchun ilovaga admin sifatida kira olmaydi (Django `is_superuser` bayrog'i ilova rollariga ta'sir qilmaydi). Admin `role='admin'` bo'lishi kerak:

```powershell
# variant A (tavsiya): to'g'ridan-to'g'ri
.\venv\Scripts\python.exe manage.py shell -c "from django.contrib.auth import get_user_model as g; g().objects.create_user(username='admin', password='<kuchli-parol>', role='admin', first_name='Admin')"

# variant B: createsuperuser, keyin rolni tuzatish
.\venv\Scripts\python.exe manage.py createsuperuser
.\venv\Scripts\python.exe manage.py shell -c "from django.contrib.auth import get_user_model as g; g().objects.filter(username='<username>').update(role='admin')"
```

(Linuxda `python manage.py shell -c "..."` — bir xil.) Boshqa foydalanuvchilar ilovaning o'zida ro'yxatdan o'tadi; o'qituvchilikni admin tasdiqlaydi.

**Serverni ishga tushirish:**

```powershell
.\venv\Scripts\python.exe manage.py runserver 8000
```

API: `http://127.0.0.1:8000/api/`. Sozlamalar muhit o'zgaruvchilari orqali (pastga qarang); dev uchun hech narsa shart emas.

### 2. Frontend

```powershell
cd frontend
npm install
copy .env.example .env      # Linux/macOS: cp .env.example .env ; kerak bo'lsa VITE_API_URL ni o'zgartiring
npm run dev                 # http://localhost:5173
```

Brauzerda `http://localhost:5173` ni oching (127.0.0.1 emas: Vite `localhost` da tinglaydi; backend CORS ikkalasiga ruxsat bergan). Port band bo'lsa Vite ishga tushmaydi (`strictPort`).

## Muhit o'zgaruvchilari

### Backend (hammasi ixtiyoriy, dev uchun default'lar yetarli)

Backend `.env` faylini **o'zi o'qimaydi** (python-dotenv ishlatilmaydi): qiymatlarni muhit o'zgaruvchisi sifatida bering (PowerShell `$env:NAME='...'`, `export`, systemd `Environment=`/`EnvironmentFile=`, Docker `environment:`/`--env-file`, process manager). Namuna va izohlar: [`backend/.env.example`](backend/.env.example).

| O'zgaruvchi | Default | Izoh |
|---|---|---|
| `DJANGO_DEBUG` | `1` | `0` = prod. Prodda `DJANGO_SECRET_KEY` majburiy |
| `DJANGO_SECRET_KEY` | dev kaliti | Prodda majburiy, 50+ belgi |
| `DJANGO_ALLOWED_HOSTS` | bo'sh | Vergul bilan: `exam.example.com,www.example.com` |
| `DJANGO_CORS_ALLOWED_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Frontend origin'lari, sxema bilan |
| `DJANGO_LOG_LEVEL` | `INFO` | `DEBUG`/`INFO`/`WARNING`/`ERROR` |
| `DJANGO_SECURE_SSL_REDIRECT` | `0` | `1` = HTTP -> HTTPS (faqat `DEBUG=0`) |
| `DJANGO_SECURE_HSTS_SECONDS` | `0` | Masalan `31536000` |
| `DJANGO_SECURE_HSTS_INCLUDE_SUBDOMAINS` | `0` | `1` bilan yoqiladi |
| `DJANGO_SECURE_HSTS_PRELOAD` | `0` | `1` bilan yoqiladi |
| `DJANGO_BEHIND_PROXY` | `0` | `1` = reverse proxy ortida (`X-Forwarded-Proto`) |
| `DJANGO_NUM_PROXIES` | `0` (`BEHIND_PROXY=1` bo'lsa `1`) | Throttle IP'si uchun proxylar soni |
| `DJANGO_THROTTLE_LOGIN` | `120/min` | IP bo'yicha login |
| `DJANGO_THROTTLE_LOGIN_USER` | `10/min` | IP + username bo'yicha login |
| `DJANGO_THROTTLE_REGISTER` | `30/min` | IP bo'yicha ro'yxatdan o'tish |
| `DJANGO_THROTTLE_PASSWORD` | `5/min` | Parol almashtirish (foydalanuvchi bo'yicha) |
| `DJANGO_THROTTLE_LOGOUT` | `30/min` | IP bo'yicha logout |
| `DJANGO_THROTTLE_IMPORT` | `10/min` | Excel import (foydalanuvchi bo'yicha) |
| `DJANGO_THROTTLE_TEACHER_REQUEST` | `5/min` | O'qituvchilik so'rovi (foydalanuvchi bo'yicha) |
| `DJANGO_THROTTLE_PASSWORD_RESET` / `_BULK_USERS` / `_DUPLICATE` | `30/min` / `10/min` / `30/min` | Parol tiklash, ommaviy yaratish, nusxalash |
| `DATABASE_URL` | bo'sh (SQLite) | `postgres://user:pass@host:5432/db?sslmode=require` (`conn_max_age`, `conn_health_checks`). Drayver: `requirements-prod.txt` |
| `SENTRY_DSN` | bo'sh (o'chiq) | Ixtiyoriy Sentry (PII va parol/token tozalanadi); `SENTRY_TRACES_SAMPLE_RATE` (0), `SENTRY_ENVIRONMENT` |

### Bosqich 11a: yangi buyruqlar

- `manage.py backup_db [--output-dir backups] [--keep 14]` — SQLite (onlayn) va PostgreSQL (`pg_dump`) zaxirasi.
- `manage.py cleanup_media [--dry-run] [--min-age-hours 24]` — yetim media fayllar (avval `--dry-run`).
- Deploy namunalari: [`deploy/`](deploy/README.md) (docker-compose, nginx, Dockerfile) — **sinalmagan**.

### Frontend

| O'zgaruvchi | Default | Izoh |
|---|---|---|
| `VITE_API_URL` | dev/test: `http://127.0.0.1:8000/api` | Backend API manzili, oxirida slashsiz. **Prod build'da MAJBURIY** (berilmasa build xato bilan to'xtaydi). Build vaqtida bundle'ga yoziladi: o'zgarsa qayta build kerak |
| `VITE_APP_NAME` | `BM Examer` | Sayt nomi (sarlavha, logotip yonidagi matn, footer, manifest, og:site_name). Build vaqtida |
| `VITE_SITE_URL` | bo'sh | Ixtiyoriy: `https://exam.uz` — berilsa `og:image`/`twitter:image` qo'shiladi |

## Testlar, lint, build

```powershell
# Backend (502 test, ~1-2 daqiqa)
cd backend
.\venv\Scripts\python.exe manage.py test
.\venv\Scripts\ruff.exe check .
.\venv\Scripts\python.exe manage.py check --deploy      # prod env bilan

# Frontend
cd frontend
npm run lint            # ESLint, 0 warning talab qilinadi
npm test                # Vitest (jsdom + axe); 1617 ta test; 2 yadroli mashinada ~15-30 daqiqa. Bitta fayl: npx vitest run <fayl>
$env:VITE_API_URL='https://api.example.uz/api'; npm run build
npm audit
```

Frontend testlari backend'siz ishlaydi (API soxtalashtirilgan). `codeHints.test.js` backend kodini faqat **o'qiydi** (xato kodlari sinxronligi uchun).

## Loyiha tuzilmasi

```
BM_examer_Zilola/
├── README.md                  # shu fayl
├── development_plan.md        # reja (bosqichlar, modellar, endpointlar)
├── backend/
│   ├── manage.py
│   ├── requirements*.txt      # runtime / dev (+ruff) / prod (+gunicorn)
│   ├── .env.example           # muhit o'zgaruvchilari namunasi (backend o'zi o'qimaydi)
│   ├── config/                # settings.py, urls.py, wsgi/asgi
│   └── apps/
│       ├── accounts/          # User (role), auth, JWT, profil, foydalanuvchilar, o'qituvchi so'rovi
│       ├── subjects/          # fanlar
│       ├── tests_app/         # test, savol, variant, start/save/submit, Excel/Word import-eksport
│       ├── question_bank/     # savol banklari
│       ├── results/           # urinishlar, natijalar, reyting, statistika, PDF/Excel eksport
│       ├── classes/           # sinflar, a'zolik, testni sinflarga tayinlash
│       └── notifications/     # bildirishnomalar (+ unread_count)
└── frontend/
    ├── index.html, vite.config.js
    ├── vite-plugins/brand.js  # build-time brend almashtirish (VITE_APP_NAME)
    ├── public/                # logo.svg, manifest (shablon), robots.txt, ikonkalar, theme-init.js
    └── src/
        ├── api/               # Axios mijozi (JWT refresh), endpoint funksiyalari
        ├── components/        # common/, layout/, charts/, exam/, results/, notifications/, routing/
        ├── context/           # Auth, Theme, Notifications
        ├── hooks/             # useAsync, useAutosave, useCountdown, useRobots, ...
        ├── pages/             # auth/, admin/, teacher/, student/ (+take/)
        ├── styles/, utils/, test/
        └── App.jsx, main.jsx
```

## Deploy

To'liq ro'yxatlar mavjud, takrorlanmaydi:

- **Backend:** [`backend/README.md` -> PROD CHECKLIST](backend/README.md#prod-checklist) (env, HTTPS/HSTS, proxy, CORS, media, cache, nginx, cron, PostgreSQL, zaxira).
- **Frontend:** [`frontend/README.md`](frontend/README.md) -> "Deploy: tavsiya etilgan xavfsizlik sarlavhalari" va "Bosqich 7c" (kesh sarlavhalari, siqish, SPA fallback).

Qisqacha:

1. Backend: `DJANGO_DEBUG=0`, `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, `DJANGO_CORS_ALLOWED_ORIGINS`; `pip install -r requirements-prod.txt` (gunicorn); `manage.py migrate`, `collectstatic`; `manage.py check --deploy` toza bo'lsin.
2. Frontend: `VITE_API_URL=https://api.example.uz/api npm run build` -> `frontend/dist` ni statik hostingda bering; barcha yo'llar `index.html` ga qaytsin (`try_files $uri /index.html`).
3. **Cron (majburiy tavsiya):**
   ```
   */5 * * * *  cd /srv/bm/backend && ./venv/bin/python manage.py close_expired_attempts   # vaqti o'tgan ochiq urinishlarni hisoblab yopadi
   17 3 * * *   cd /srv/bm/backend && ./venv/bin/python manage.py flushexpiredtokens       # muddati o'tgan JWT yozuvlarini tozalaydi
   ```
   Windowsda — Task Scheduler (`manage.py ...` ni venv python bilan).
4. Zaxira: `manage.py backup_db` (cron) va `backend/media/`. Docker/PostgreSQL/nginx namunalari: [`deploy/README.md`](deploy/README.md).

## Xavfsizlik eslatmalari

- **JWT `localStorage` da** saqlanadi (`bm_access`, `bm_refresh`): sessiya yangilashdan/tablar orasida saqlanadi, lekin XSS bo'lsa token o'qilishi mumkin. Himoya: React escape, KaTeX `trust:false`, `dangerouslySetInnerHTML` faqat KaTeX chiqishida, qat'iy CSP (frontend README'dagi sarlavhalar). Muqobil — httpOnly cookie — backend o'zgarishini talab qiladi (hozir qilinmagan).
- **Throttling:** login (IP va IP+username), ro'yxatdan o'tish, parol, import, o'qituvchi so'rovi; 429 + `Retry-After`. Hisoblagich Django cache'ida (default har jarayon uchun alohida — prodda umumiy cache kerak).
- **CSP:** `script-src 'self'` (inline skript yo'q), `frame-ancestors 'none'` va boshqalar — frontend README'dagi sarlavhalarni reverse proxy'da qo'shing.
- Rol tekshiruvi **serverda** majburlanadi; frontend marshrutlari (`RoleRoute`) faqat qulaylik. O'qituvchi roli faqat admin tasdig'i bilan beriladi.
- Prodda `/admin/` (Django admin) URL'ini almashtiring yoki IP bilan cheklang.
- Service Worker ATAYIN yo'q (imtihon ilovasida eskirgan keshlangan kod xavfli) — [frontend/README](frontend/README.md#bosqich-7c-yakuniy-sayqal).

## Brendni o'zgartirish

1. **Nom:** `frontend/.env` (yoki build buyrug'i) ga `VITE_APP_NAME=Mening Maktabim` yozing. Sarlavha ("Sahifa | Nom"), logotip yonidagi matn, footer, `<title>`, `og:site_name`, `manifest.webmanifest` (`name`/`short_name`) build vaqtida shundan olinadi. Qayta build kerak: `VITE_API_URL=... VITE_APP_NAME="Mening Maktabim" npm run build`.
2. **Logotip:** `frontend/public/logo.svg` ni o'z logotipingiz bilan almashtiring (kvadrat, yumaloq burchakli, ~64x64 viewBox; navbar, login va favicon shu fayldan). PNG ikonkalarni (`public/icons/icon-192.png`, `icon-512.png`, `maskable-512.png`, `apple-touch-icon-180.png`) shu logotipdan yangidan tayyorlab, nomini o'zgartirmay almashtiring.
3. **Ranglar:** dizayn tokenlari `frontend/src/styles/index.css` boshida (`:root[data-theme='dark']` va `[data-theme='light']`): `--primary`, `--gradient`, `--bg`, `--chart-N` va h.k. Ikkala mavzuni o'zgartiring va kontrastni (matn >= 4.5:1) tekshiring. Brauzer paneli rangi: `index.html` dagi `theme-color`, `frontend/src/utils/theme.js` (`THEME_COLORS`), `public/theme-init.js`, `manifest.webmanifest` (`theme_color`).
4. Ixtiyoriy: `VITE_SITE_URL=https://domen.uz` — `og:image` uchun. `description` matni `index.html` da.
5. **Parolni unutdingizmi?** `/login` da havola `/forgot-password` sahifasiga olib boradi: parolni faqat administrator tiklaydi (email orqali tiklash yo'q); aloqa `VITE_CONTACT_*` dan (bo'sh bo'lsa ko'rsatilmaydi).

## GitHub'ga yuklash

1. https://github.com da akkaunt oching (yoki kiring) va **New repository** bosing: nom bering, **Private** tavsiya etiladi; "Add README/.gitignore" ni BELGILAMANG (bo'sh repo kerak).
2. Loyiha papkasida (`main` shoxida, commit'lar bor):
   ```powershell
   git remote add origin https://github.com/<akkaunt>/<repo>.git
   git push -u origin main
   ```
   Parol so'ralsa — GitHub parolini emas, **Personal Access Token** (Settings -> Developer settings) yoki SSH kalitdan foydalaning.
3. **Yuklanmasligi kerak (`.gitignore` da bor):** `.env`/`.env.*` (faqat `.env.example` ketadi), `DEMO_LOGINS.txt`, `db.sqlite3`, `backend/media/`, `backend/backups/`, `venv/`, `node_modules/`, `dist/`. Tekshirish: `git ls-files | findstr /i "env DEMO sqlite backups"` — faqat `.env.example` chiqishi kerak.
4. **Ehtiyot:** parol/kalit/token (Django `SECRET_KEY`, Sentry DSN, DB paroli) hech qachon commit qilinmasin. Tarixga tushib qolgan bo'lsa, faylni keyin o'chirish YETMAYDI (tarixda qoladi): kalitni DARHOL almashtiring, keyin tarixni tozalang (`git filter-repo`) yoki repo'ni qayta yarating. Birinchi push'dan oldin `git log -p | findstr /i "SECRET PASSWORD token"` bilan ko'zdan kechiring.
5. **Zaxira:** GitHub — kod zaxirasi, ma'lumot zaxirasi EMAS. Baza va rasmlar repoga tushmaydi: `manage.py backup_db` (cron) va `backend/media/` ni alohida joyga (boshqa server/bulut) saqlang; zaxira fayllari sirli ma'lumot — repoga qo'shmang.

## Ma'lum cheklovlar

- **Brauzerlar:** Chrome/Edge (Chromium) da jonli sinalgan. **Firefox va Safari jonli sinalmagan** (faqat kod darajasida `build.target`: Chrome/Edge 111+, Firefox 114+, Safari 16.4+).
- **To'liq ekran:** haqiqiy `requestFullscreen` kirish/chiqish oqimi avtomatlashtirilgan brauzerda hal bo'lmadi; hodisalar emulyatsiya bilan sinalgan. Haqiqiy brauzerlarda qo'lda tekshirish kerak.
- **SQLite:** bir vaqtda ko'p yozuvchi (ko'plab o'quvchi bir vaqtda topshirsa) `database is locked` xavfini tug'diradi; WAL/IMMEDIATE yumshatadi, yo'qotmaydi. Prod: PostgreSQL.
- **Throttle hisoblagichi** `LocMemCache`: bir nechta worker/server bo'lsa limit ko'payadi — Redis/Memcached sozlang.
- **Orphan fayllar:** avatar/savol rasmi almashtirilganda eski fayl darhol o'chirilmaydi; `manage.py cleanup_media` (avval `--dry-run`) davriy tozalaydi.
- Word importda (javobsiz rejim) savolga faqat BIRINCHI rasm biriktiriladi; EMF/WMF rasmlar o'qilmaydi; jadvaldagi savollar o'qilmaydi; "Foydalanish uchun formulalar" bo'limi oxirgi "Javob:" dan keyin kelsa tashlab ketiladi. Javobsiz savolli testni faollashtirib bo'lmaydi (`questions_need_answers`).
- Word eksport savol rasmlarini o'z ichiga oladi (<= 12 cm, ko'pi bilan 50 ta); Excel eksport rasmsiz (import formatiga mos qolishi uchun).
- PostgreSQL, Docker, nginx, Sentry namunalari real muhitda **sinalmagan** (`deploy/README.md`).
- PDF shrifti tizim shriftlariga bog'liq (Linuxda `fonts-dejavu-core`).
- Backend `.env` o'qimaydi; frontend `VITE_API_URL`/`VITE_APP_NAME` build vaqtida qotadi (o'zgarsa qayta build).
- Tema/brend: Firefox/Safari'da `prefers-color-scheme` jonli o'zgarishi sinalmagan; PNG ikonkalar (`public/icons/`) `logo.svg` o'zgarsa qo'lda yangilanadi.
- Qo'shimcha ma'lum backend kamchiliklari bosqich bo'limlarida (`frontend/README.md`, "Backend kamchiliklari").

## Litsenziya

Belgilanmagan (hozircha litsenziya fayli yo'q). Loyiha egasi tomonidan tanlanganda shu yerga va `LICENSE` fayliga yozing.
