# BM Examer: Render.com ga joylash

Holat: **tayyorlangan, lekin Render'ga hali YUKLANMAGAN va SINALMAGAN** (Render hisobi, GitHub repo va haqiqiy Postgres
kerak). Lokal ishlash (`ISHGA_TUSHIRISH.bat`, DEBUG=1, SQLite) o'zgarmagan. Render'dan tashqari variant (VPS + Docker +
nginx): `deploy/README.md`.

## 1. Arxitektura va qarorlar

| Qaror | Tanlov | Nima uchun / trade-off |
|---|---|---|
| Servislar | **Ikkita**: backend (Web Service) + frontend (Static Site) + Postgres | Static Site bepul va uxlamaydi; frontend allaqachon `VITE_API_URL` va CORS bilan cross-origin ishlashga tayyor, JWT `Authorization` headerida (cookie yo'q) -> CSRF muammosi yo'q. Minus: ikki URL, CORS/SITE_URL ni ikkinchi qadamda to'ldirish kerak. Bitta servis (Django dist'ni berishi) uchun Render'da Node + Python build birga kerak va kod o'zgarishi ko'proq: ishonchsizroq. |
| DB | `DATABASE_URL` bo'lsa PostgreSQL, yo'qsa SQLite | Mavjud `config/dburl.py` (stdlib parser, testlangan): dj-database-url qo'shilmadi, ortiqcha bog'liqlik. Migratsiyalarda SQLite'ga xos SQL yo'q (faqat `RunPython` ORM va CheckConstraint); real Postgres'da hali yurgizilmagan. |
| Static (admin CSS) | WhiteNoise (faqat DEBUG=0) | nginx kerak emas. |
| Media | Django cheklangan view (`config/media.py`): faqat png/jpg/jpeg/gif/webp, GET/HEAD, nosniff | `DJANGO_SERVE_MEDIA=1`. Yuklangan fayl `.html/.svg` bo'lsa ham berilmaydi (XSS). |
| Media saqlash | `DJANGO_MEDIA_ROOT` env; doimiy disk = pullik | Eng kam xavfli yo'l: kod o'zgarmaydi, faqat env + disk. Tashqi storage (S3/Cloudinary) kelajak ishi (`django-storages`, `DEFAULT_FILE_STORAGE`), hozir qilinmadi. |

## 2. Planlar va cheklovlar (render.yaml da `free`)

- **Free web service**: 15 daqiqa trafiksiz qolsa uxlaydi, keyingi so'rov 30-60 s kutadi. Imtihon paytida mos emas.
- **Free PostgreSQL**: yaratilgandan **30 kun** o'tgach o'chadi. Zaxira yo'q. Bu yerda o'quvchi natijalari bor: production uchun pullik plan.
- **Free web service'da doimiy disk yo'q**: avatar va savol rasmlari qayta deploy/uxlashdan keyin **yo'qoladi** (DB'da yo'l qoladi, fayl yo'q).
- Free'da Shell va `preDeployCommand` yo'q: shuning uchun `migrate` va `ensure_admin` start buyrug'ida.
- Production tavsiyasi: web `starter` (+ disk 1 GB), Postgres `basic-256mb`+. **Narxlar Render saytida o'zgaradi: render.com/pricing dan tekshiring.** Plan nomlari ham o'zgargan bo'lishi mumkin.

## 3. Qadamlar

1. Loyihani GitHub'ga yuklang (`.env`, `db.sqlite3`, `media/` `.gitignore` da; sir repoga tushmasin). *(Bu men qilmadim.)*
2. Render Dashboard -> New -> **Blueprint** -> repo -> `render.yaml`. Uch resurs yaratiladi: `bm-examer-db`, `bm-examer-api`, `bm-examer`.
3. Dashboard so'ragan `sync: false` qiymatlar. `VITE_API_URL` BO'SH QOLMASIN (bo'sh bo'lsa frontend build yiqiladi): birinchi marta vaqtinchalik `https://placeholder.onrender.com/api` kiriting, API URL ma'lum bo'lgach to'g'rilab qayta deploy qiling. Qolganlarini (`DJANGO_CORS_ALLOWED_ORIGINS`, `SITE_URL`, `DJANGO_CSRF_TRUSTED_ORIGINS`) bo'sh qoldirsangiz bo'ladi, keyin to'ldiring. `BM_ADMIN_USERNAME` va `BM_ADMIN_PASSWORD` ni darhol kiriting (5-qadam).
4. Birinchi deploy tugagach URL'larni bilasiz (masalan `https://bm-examer-api.onrender.com`, `https://bm-examer.onrender.com`). Quyidagilarni kiriting va ikkala servisni **qayta deploy** qiling (VITE_ build vaqtida kiradi):
   - frontend: `VITE_API_URL=https://bm-examer-api.onrender.com/api`
   - backend: `DJANGO_CORS_ALLOWED_ORIGINS=https://bm-examer.onrender.com`, `SITE_URL=https://bm-examer.onrender.com`, `DJANGO_CSRF_TRUSTED_ORIGINS=https://bm-examer-api.onrender.com`
5. Birinchi admin: backend env'ga `BM_ADMIN_USERNAME` va kuchli `BM_ADMIN_PASSWORD` (Django validatoridan o'tishi shart) kiriting -> deploy. `ensure_admin` role=admin yaratadi, kirgach parol almashtirish majburiy. Parol Django validatoridan o'tmasa yoki `BM_ADMIN_USERNAME` mavjud admin bo'lmagan foydalanuvchiga to'g'ri kelsa, `ensure_admin` xato chiqaradi: servis baribir ko'tariladi (start buyrug'ida `|| true`), lekin admin yaratilmaydi: Logs'da "ensure_admin" xatosini qidiring. **Keyin `BM_ADMIN_PASSWORD` ni o'chiring.** Mavjud foydalanuvchi paroli hech qachon o'zgartirilmaydi. `createsuperuser` ishlatmang: u role=student beradi.
   **Birinchi deployda tekshiring (lokalda sinab bo'lmagan):** (a) `/healthz` Render health-check'dan 400 (`DisallowedHost`) bermayaptimi, bersa `DJANGO_ALLOWED_HOSTS=.onrender.com` qo'shing; (b) Python 3.14 qabul qilinmasa `PYTHON_VERSION` ni `3.13.x` ga tushiring; (c) bazadagi migratsiya va ilova Postgres'da birinchi marta ishlaydi (testlar faqat SQLite'da yurgan): asosiy oqimlarni (login, test yaratish, imtihon, natija) qo'lda bir marta o'ting; (d) throttle hamma uchun bitta IP deb hisoblasa `DJANGO_NUM_PROXIES=2`.
6. HSTS: hammasi ishlagach `DJANGO_SECURE_HSTS_SECONDS` ni `300` dan `31536000` ga ko'taring (qaytarib bo'lmaydi: avval sinang).

## 4. Env o'zgaruvchilar

| O'zgaruvchi | Qayerda | Qiymat |
|---|---|---|
| `DJANGO_DEBUG` | api | `0` (lokal default `1`) |
| `DJANGO_SECRET_KEY` | api | `generateValue` (yo'q bo'lsa ilova ishga tushmaydi). Render qiymati ~44 belgi: Django `check --deploy` W009 (50 belgidan kam) berishi mumkin; xohlasangiz 64 belgili o'zingiznikini qo'ying |
| `DATABASE_URL` | api | Blueprint avtomatik (`fromDatabase`) |
| `DJANGO_ALLOWED_HOSTS` | api | ixtiyoriy; `RENDER_EXTERNAL_HOSTNAME` o'zi qo'shiladi. Maxsus domen: vergul bilan |
| `DJANGO_CORS_ALLOWED_ORIGINS` | api | frontend URL (sxema bilan, slashsiz) |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | api | backend URL (faqat `/admin/` uchun) |
| `SITE_URL`, `SITE_NAME` | api | frontend URL (sertifikat QR), sayt nomi |
| `DJANGO_BEHIND_PROXY`, `DJANGO_SECURE_SSL_REDIRECT`, `DJANGO_SECURE_HSTS_SECONDS` | api | `1`, `1`, `300` -> `31536000` |
| `DJANGO_NUM_PROXIES` | api | default 1 (BEHIND_PROXY bilan). Render'da proxy zanjiri uzunligi **tekshirilmagan**: throttle hamma uchun bitta IP deb hisoblasa `2` ni sinang |
| `DJANGO_MEDIA_ROOT` | api | doimiy disk bilan: `/var/data/media` |
| `DJANGO_SERVE_MEDIA` | api | `1` (nginx/CDN yo'q) |
| `EXAM_LEAVE_LIMIT` | api | 1..10, default 2 (`ISHGA_TUSHIRISH.bat` lokalda 3 qo'yadi; prodda kerak bo'lsa qo'ying) |
| `BM_ADMIN_USERNAME/PASSWORD/EMAIL` | api | birinchi admin (yuqorida) |
| `DJANGO_THROTTLE_*`, `DJANGO_LOG_LEVEL`, `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `SENTRY_TRACES_SAMPLE_RATE` | api | ixtiyoriy, `backend/.env.example` |
| `DJANGO_SECURE_HSTS_INCLUDE_SUBDOMAINS`, `DJANGO_SECURE_HSTS_PRELOAD` | api | ixtiyoriy (`check --deploy` W005/W021 ni yopadi). Preload qaytarib bo'lmaydi: faqat o'z domeningiz bo'lib, hamma subdomen HTTPS ekaniga ishonsangiz yoqing; `*.onrender.com` da yoqmang |
| `RENDER_EXTERNAL_HOSTNAME` | api | Render o'zi beradi (qo'lda kiritmang) |
| `VITE_SITE_URL` | frontend | ixtiyoriy: ommaviy saytning to'liq URL'i (og:image uchun) |
| `WEB_CONCURRENCY`, `PYTHON_VERSION` | api | gunicorn worker soni; Python (3.14 qo'llanmasa 3.13) |
| `VITE_API_URL` | frontend | `https://<api>.onrender.com/api` (majburiy: bo'lmasa build yiqiladi) |
| `VITE_CONTACT_*`, `VITE_APP_NAME` | frontend | ixtiyoriy |

Maxfiy qiymatlar faqat Dashboard'da; `render.yaml` da haqiqiy sir yo'q.

## 5. Boshlang'ich ma'lumot

- Demo hisoblar (`DEMO_LOGINS.txt`) prodda **yaratilmaydi**: ular lokal skriptlarda, deploy buyruqlarida yo'q.
- **Olimpiada testlari avtomatik (free'da tavsiya):** admin panelda `oqituvchi` nomli o'qituvchi yarating (Foydalanuvchilar -> yaratish), keyin serverni qayta ishga tushiring: `startCommand` `BM_SEED_TEACHER` (default `oqituvchi`) o'qituvchisi uchun `seed_olympiad_tests --activate` ni bajaradi (idempotent, mavjudini o'tkazib yuboradi; o'qituvchi topilmasa faqat logga yozadi). Boshqa username kerak bo'lsa shu env'ni o'zgartiring, o'chirish uchun bo'sh qoldiring.
- Fanlar/testlar (o'qituvchi hisobi kerak; avval admin orqali o'qituvchi yarating). Free'da Shell yo'q: komputeringizdan prod DB'ga **tashqi ulanish URL'i** bilan (Postgres `ipAllowList` ga o'z IP'ingizni qo'shing):
  ```
  cd backend
  set DATABASE_URL=<Render External Database URL>     (PowerShell: $env:DATABASE_URL="...")
  set DJANGO_DEBUG=0 & set DJANGO_SECRET_KEY=<istalgan 50+ belgi>
  venv\Scripts\python manage.py seed_olympiad_tests --teacher <username> --activate
  venv\Scripts\python manage.py seed_sample_tests --teacher <username>
  ```
  Pullik planda: Render Shell'da shu buyruqlar (`--teacher` bilan). Avval `seed_*` ni lokal bazada sinab ko'ring; bu buyruqlar DRAFT/faol testlar yaratadi.
- Tozalash/xizmat buyruqlari: `flushexpiredtokens`, `close_expired_attempts` (Render Cron Job, pullik), `backup_db` (pg_dump kerak: free web'da yo'q).

## 6. Tekshirish ro'yxati

- [ ] `https://<api>/healthz` -> `ok`
- [ ] Frontend ochiladi; sahifani yangilash (F5) / to'g'ridan-to'g'ri `/login` ishlaydi (SPA rewrite)
- [ ] Login (admin), parolni majburiy almashtirish
- [ ] Brauzer konsolida CORS xatosi yo'q
- [ ] Avatar/savol rasmi yuklanib ko'rinadi (free: qayta deploydan keyin yo'qolishini biling)
- [ ] `/admin/` CSS bilan ochiladi (WhiteNoise)
- [ ] Sertifikat PDF'dagi QR `SITE_URL` ga olib boradi
- [ ] Throttle: bir IP ning ikki foydalanuvchisi bir-birini bloklamaydi (`NUM_PROXIES`)
- [ ] Free'da: uxlagan servisning birinchi so'rovi kutadi (kutilgan xulq)

## 7. Ma'lum cheklovlar / sinalmagan

- Render'ga yuklanmagan; real Postgres'da migratsiya va testlar yurgizilmagan (testlar SQLite'da). Birinchi deploy'da loglarni kuzating.
- WhiteNoise/gunicorn/psycopg lokal venv'ga o'rnatilmagan (so'ralgani bo'yicha); prod rejim lokalda WhiteNoise'siz tekshirilgan (paket yo'q bo'lsa ogohlantirish chiqadi, ilova ishlaydi).
- `PYTHON_VERSION=3.14.0` Render tomonidan qo'llanishi tasdiqlanmagan.
- Media Django orqali beriladi: kichik yuk uchun yetarli; ko'p foydalanuvchida CDN/S3 kerak.
- Throttle hisoblagichi `LocMemCache`: worker soniga ko'paytirilib yumshaydi (`deploy/README.md` §8).
- Free web service va 2 worker, `--timeout 120`: katta Excel import/eksport sekin bo'lishi mumkin.
- Tashqi storage (S3/Cloudinary) — kelajak ishi.

## 8. Yangilash

`git push` -> Render avtomatik deploy qiladi (`autoDeployTrigger: commit`, main branch). Eslatma: har push ishlayotgan serverni qayta ishga tushiradi (bepul planda 1-2 daqiqa uzilish); imtihon paytida push qilmang. Migratsiya har start'da bajariladi. Migratsiyali yangilanishdan oldin Postgres zaxirasi (pullik planda Render backups; free'da yo'q).
