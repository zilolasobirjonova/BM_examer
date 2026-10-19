# BM_examer backend (Django 5 + DRF)

## Ishga tushirish (Windows / PowerShell)

```powershell
cd backend
python -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements-dev.txt   # runtime + ruff
.\venv\Scripts\python.exe manage.py migrate
.\venv\Scripts\python.exe manage.py runserver 8000
```

## Testlar va statik tahlil

```powershell
.\venv\Scripts\python.exe manage.py test      # barcha testlar
.\venv\Scripts\ruff.exe check .               # E, F, W, I; line-length 120 (ruff.toml)
.\venv\Scripts\python.exe manage.py check --deploy   # prod env bilan (pastga qarang)
```

`manage.py test` da parol hasher arzon va throttle tezliklari juda baland qilinadi (settings.py oxirida).
Throttle testlari (`apps/accounts/test_security.py`) real limitni `ScopedRateThrottle.THROTTLE_RATES` ni
patch qilib o'rnatadi: DRF tezliklarni import vaqtida o'qiydi, shuning uchun `override_settings` yetmaydi.

## Muhit o'zgaruvchilari

| O'zgaruvchi | Default | Izoh |
|---|---|---|
| `DJANGO_DEBUG` | `1` | `0` = prod. Prodda dev (`django-insecure`) kalit bilan ishga tushmaydi (ImproperlyConfigured) |
| `DJANGO_SECRET_KEY` | dev kalit | Prodda majburiy, 50+ belgi |
| `DJANGO_ALLOWED_HOSTS` | bo'sh | vergul bilan: `example.com,www.example.com` |
| `DJANGO_SECURE_SSL_REDIRECT` | `0` | `1` = HTTP -> HTTPS (faqat DEBUG=0) |
| `DJANGO_SECURE_HSTS_SECONDS` | `0` | masalan `31536000` (avval kichik qiymat bilan sinang) |
| `DJANGO_SECURE_HSTS_INCLUDE_SUBDOMAINS` / `DJANGO_SECURE_HSTS_PRELOAD` | `0` | `1` bilan yoqiladi |
| `DJANGO_BEHIND_PROXY` | `0` | `1` = `X-Forwarded-Proto: https` ga ishonish (nginx ortida) va `NUM_PROXIES` default'i 1 bo'ladi |
| `DJANGO_NUM_PROXIES` | `0`; `BEHIND_PROXY=1` bo'lsa `1` | Throttle uchun IP: 0 = faqat `REMOTE_ADDR`. Proxy ortida bo'lsa proxylar soni (pastdagi ogohlantirishga qarang) |
| `DJANGO_CORS_ALLOWED_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Vergul bilan, sxema bilan: `https://exam.example.com` |
| `DJANGO_LOG_LEVEL` | `INFO` | Console log darajasi (`DEBUG`/`INFO`/`WARNING`/`ERROR`) |
| `DJANGO_THROTTLE_LOGIN` | `120/min` | IP bo'yicha (sinfxona bitta IP ortida bo'lishi mumkin) |
| `DJANGO_THROTTLE_LOGIN_USER` | `10/min` | IP + username juftligi bo'yicha (bitta akkauntga brute-force) |
| `DJANGO_THROTTLE_REGISTER` | `30/min` | IP bo'yicha |
| `DJANGO_THROTTLE_PASSWORD` | `5/min` | foydalanuvchi bo'yicha (change-password) |
| `DJANGO_THROTTLE_LOGOUT` | `30/min` | IP bo'yicha |
| `DJANGO_THROTTLE_IMPORT` | `10/min` | foydalanuvchi bo'yicha (Excel import) |
| `DJANGO_THROTTLE_TEACHER_REQUEST` | `5/min` | foydalanuvchi bo'yicha (`/auth/request-teacher/`) |

> **OGOHLANTIRISH (proxy ortida):** `DJANGO_BEHIND_PROXY=1` bo'lsa-yu `DJANGO_NUM_PROXIES=0` qilib qo'yilsa
> (va `DEBUG=0`), `REMOTE_ADDR` doim nginx'ning IP si bo'ladi: BARCHA foydalanuvchilar bitta throttle chelagini
> bo'lishadi (login limiti hammaga bir vaqtda tugaydi). Shuning uchun `BEHIND_PROXY=1` da `NUM_PROXIES`
> berilmasa 1 olinadi, aniq `0` berilsa ishga tushishda `RuntimeWarning` chiqadi. Aksincha, proxy yo'q
> bo'lib `NUM_PROXIES>0` bo'lsa, mijoz `X-Forwarded-For` ni soxtalashtirib limitni aylanib o'ta oladi.

`DJANGO_DEBUG=0` da avtomatik yoqiladi: `SESSION_COOKIE_SECURE`, `CSRF_COOKIE_SECURE`,
`SECURE_CONTENT_TYPE_NOSNIFF`.

## Throttling (429)

DRF `ScopedRateThrottle` (scope, default va hisoblash kaliti):

| Scope | Endpoint | Default | Kalit |
|---|---|---|---|
| `login` | `POST /api/auth/login/` | `120/min` | IP |
| `login_user` | `POST /api/auth/login/` | `10/min` | IP + username |
| `register` | `POST /api/auth/register/` | `30/min` | IP |
| `password` | `POST /api/auth/change-password/` | `5/min` | foydalanuvchi |
| `logout` | `POST /api/auth/logout/` | `30/min` | IP |
| `import` | `POST /api/questions/import/` | `10/min` | foydalanuvchi |
| `teacher_request` | `POST /api/auth/request-teacher/` | `5/min` | foydalanuvchi |

Javob:

```
HTTP 429
Retry-After: 42
{"detail": "Juda ko'p urinish. 42 soniyadan keyin qayta urinib ko'ring.", "code": "throttled"}
```

Hisoblagich Django cache'ida (default `LocMemCache` — har jarayon uchun alohida). Prodda bir nechta
worker/server bo'lsa umumiy cache (Redis/Memcached) sozlang, aks holda limit worker soniga ko'payadi.

## JWT: rotation + blacklist

- Access 60 daqiqa, refresh 7 kun. `ROTATE_REFRESH_TOKENS` + `BLACKLIST_AFTER_ROTATION`: `/api/auth/refresh/`
  har safar yangi `refresh` qaytaradi, eskisi ishlamaydi. Frontend yangi refreshni saqlashi shart.
- `POST /api/auth/logout/` `{"refresh": "..."}`: 205 (bo'sh tana). Yaroqsiz / yo'q / allaqachon bekor qilingan
  token: 400 `{"detail": ..., "code": "invalid_token"}`. Autentifikatsiyasiz (AllowAny): access muddati
  o'tgan bo'lsa ham logout ishlaydi, refreshning o'zi egalik isboti.
- `POST /api/auth/change-password/`: parol o'zgargach foydalanuvchining BARCHA refreshlari bekor qilinadi;
  javob `{"detail", "access", "refresh"}` (joriy sessiya uchun yangi juftlik).
  Eski ACCESS tokenlar (stateless) muddati tugaguncha (max 60 daqiqa) ishlashda davom etadi.
- Nofaol (`is_active=False`) yoki o'chirilgan foydalanuvchi refresh bilan yangi access ola olmaydi (401);
  nofaol foydalanuvchining mavjud access tokeni ham darhol rad etiladi.

### Eski tokenlarni tozalash

`OutstandingToken` / `BlacklistedToken` jadvallari o'sib boradi. Muddati o'tganlarini tozalang
(cron / Task Scheduler orqali, masalan kuniga bir marta):

```powershell
.\venv\Scripts\python.exe manage.py flushexpiredtokens
```

## Excel import xavfsizligi

`POST /api/questions/import/` `.xlsx` ni ochishdan OLDIN zip tuzilmasini tekshiradi (`check_xlsx_safety`):
fayllar soni <= 200, dekompressiya yig'indisi <= 20 MB, bitta worksheet XML <= 15 MB, siqish nisbati <= 200
(1 MB dan katta ichki fayllar uchun), worksheet'da katak <= 100 000 va qator <= 20 000. E'lon qilingan
o'lchamga ishonilmaydi: ichki fayllar bo'laklab dekompressiya qilinib, limitdan oshishi bilan to'xtatiladi.
Ustunlar `max_col=20` bilan cheklangan, `points` faqat 1..100 butun son. Rad etilsa: `400 {"code": "invalid_file"}`.

## Xato xabarlari (o'zbekcha)

`apps/accounts/exceptions.py` DRF/Django/simplejwt'ning inglizcha standart xabarlarini (`required`, `blank`,
`invalid`, `max_length`, `password_too_short`, `not_authenticated`, `token_not_valid`, ...) o'zbekchaga o'giradi.
Jadvalda yo'q kod/matn o'zgarishsiz qoladi; `ApiError` va serializer'lardagi o'zimizning o'zbekcha xabarlarga
tegilmaydi. Yangi standart xabar paydo bo'lsa, `_RULES` ga qator qo'shing.

## O'qituvchi roli (so'rov + admin tasdig'i)

Ommaviy ro'yxatdan o'tishda `role=teacher` yuborilsa akkaunt `role=student`, `teacher_request=pending` bilan
yaratiladi. O'quvchi keyinroq ham `POST /api/auth/request-teacher/` yuborishi mumkin (faqat holat `''` yoki
`rejected`; pending bo'lsa `409 already_requested`). Admin: `GET /api/users/?teacher_request=pending`,
`POST /api/users/{id}/approve-teacher/` (role=teacher, so'rov tozalanadi), `POST /api/users/{id}/reject-teacher/`
(`rejected`); pending bo'lmasa `409 no_pending_request`. `GET /api/users/stats/` da `pending_teacher_requests`.
Admin PUT/PATCH bilan rolni o'zgartirsa `teacher_request` `''` ga tozalanadi.

## Foydalanuvchi o'chirish va oxirgi admin

`DELETE /api/users/{id}/`: foydalanuvchi test/savol banki yaratgan yoki urinishlari bo'lsa
`409 user_has_data` (nofaol qiling: `is_active=false`). Oxirgi faol `role=admin` ni o'chirish, nofaol qilish
yoki rolini tushirish `409 last_admin`. Admin o'zini o'chira olmaydi (`cannot_delete_self`).

## Natijalar: to'g'ri javoblarni ochish va reyting

- Test `complete` qilinganda uning HAMMA ochiq urinishlari avtomatik topshiriladi (`finished_at <= deadline`);
  keyin `save-answer`/`submit`/`tab-switch` -> `409 test_not_active`, natijalar o'zgarmaydi.
- Student uchun `show_results=correct_answers|detailed` faqat test `completed` bo'lganda YOKI
  `max_attempts>0` va student shuncha urinishni tugatgan bo'lsa to'liq ochiladi; aks holda `score_only` +
  `answers_locked: true`, `reveal_condition: "attempts_exhausted_or_test_completed"`. Teacher/admin doim to'liq.
- `GET /api/results/leaderboard/{test_id}/`: studentga boshqalarning ismi `A. K.`, username `a***` ko'rinishida
  maskalanadi (`is_me` qatori to'liq); teacher/admin hammani to'liq ko'radi.

## Bildirishnomalar (`apps/notifications`)

- Model `Notification`: `user` (FK, CASCADE), `kind` (`teacher_request_approved` | `teacher_request_rejected` |
  `answers_revealed` | `test_assigned` | `class_added`), `title` (<=200), `body` (<=500, bo'sh mumkin), `link` (<=200; faqat `/` bilan boshlanuvchi
  ichki yo'l, `http://...`, `//...` rad etiladi), `is_read`, `created_at`. Tartib: yangisi birinchi.
  Indeks `(user, is_read, -created_at)` — `unread-count` bitta indeksli COUNT.
- API (faqat autentifikatsiyalangan, faqat O'Z bildirishnomalari; boshqasiniki 404): `GET /api/notifications/`
  (sahifalangan, `?is_read=true|false`), `GET /api/notifications/unread-count/` -> `{"count": N}`,
  `POST /api/notifications/{id}/read/` (idempotent, bildirishnomani qaytaradi), `POST /api/notifications/read-all/`
  -> `{"updated": n}`, `DELETE /api/notifications/{id}/` (204).
- Triggerlar: admin `approve-teacher` (yoki pending bo'lgan studentga admin PUT/PATCH bilan `role=teacher`) ->
  `teacher_request_approved`, link `/teacher`; `reject-teacher` -> `teacher_request_rejected`, link `/profile`;
  test `complete` -> tugallangan urinishi bor HAR BIR o'quvchiga bitta `answers_revealed`
  (link `/student/results/<eng oxirgi tugallangan urinish id>`; `score_only` testda matni "Natijalar yakuniy.").
- Saqlash chegarasi: har foydalanuvchida eng ko'pi 200 ta (`MAX_PER_USER`); yaratishda faqat ta'sirlangan
  foydalanuvchilar uchun indeksli COUNT, 200 dan oshsa eng eskilari o'chadi.
- Bildirishnoma xatosi asosiy amalni (tasdiqlash, `complete`) yiqitmaydi: savepoint ichida bajariladi, xato log'ga
  yoziladi (`apps.notifications.services`).

## Sinflar va tayinlash (`apps/classes`)

**Modellar.** `SchoolClass` (name <=100, owner=teacher/admin, description <=300; nom egasi doirasida katta-kichik
harfsiz unikal -> `400 name already_taken`), `ClassMembership` (unique sinf+o'quvchi; faqat `role=student`).
`Test.access` (`code` | `classes`, default `code`) va `Test.assigned_classes` (M2M, `related_name='tests'`).

**Qaror: explicit `access`.** Ko'rinish "sinflar ro'yxati bo'shmi?" dan emas, `access` maydonidan kelib chiqadi:
sinf o'chirilsa/ajratilsa `classes` test tasodifan hammaga ochilib qolmaydi. `access='classes'` da kamida 1 sinf
shart (`400 assigned_classes`); `access='code'` da sinf yuborilsa `400`, faqat `access` o'zgartirilsa eski tayinlashlar
uziladi. Teacher faqat O'Z sinflarini tayinlaydi (admin — test egasining sinflarini); begona va mavjud bo'lmagan id
uchun BIR XIL xabar ("Bu sinf sizga tegishli emas.").
`draft` va `active` testda `access`/`assigned_classes` o'zgartirish mumkin (active da ikkala yo'nalish ham);
`completed` da `400` (PATCH) / `409 test_completed` (`/assign/`). Faollashtirishda `classes` testda sinf bo'lmasa
`400 no_assigned_classes`.

**API** (hammasi autentifikatsiyalangan; xatolar `{detail, code}`):
- `GET/POST /api/classes/`, `GET/PUT/PATCH/DELETE /api/classes/{id}/` — teacher o'zinikini, admin hammasini
  (`?owner=`); begona sinf 404. `?search=`, `?ordering=name|created_at|students_count`. Student: faqat a'zo sinflari
  (`id, name, owner_name, students_count`), yozish 403.
- `DELETE` sinf: tugallanmagan (draft/active) `classes` testning YAGONA sinfi bo'lsa `409 class_in_use`; aks holda 204.
  (Django admin orqali o'chirish bu himoyani aylanib o'tadi.)
- `GET /api/classes/{id}/students/` (`?search=`, `?ordering=joined_at|username`), `POST` `{usernames?, student_ids?}`
  (<=500 jami) -> `{added, already_members, not_found, not_found_ids, not_students}` (qisman natija, atomik);
  `DELETE /api/classes/{id}/students/{student_id}/` (204/404); `POST .../students/remove/` `{student_ids}` -> `{removed}`.
- `POST /api/tests/{id}/assign/` `{access, class_ids?}` -> test obyekti (serializer bilan bir xil validatsiya).
- Test obyektida: `access`, `assigned_classes` (id'lar), `assigned_classes_info` (`[{id,name}]`) — faqat staff;
  student faqat `access` va `is_class_test`. `GET /api/tests/?access=classes|code`.

**Student ko'rinishi.** Test studentga ko'rinadi <=> `active` VA (`access='code'` YOKI shu testga tayinlangan sinf
a'zosi): ro'yxat, detail, `by-code` (ruxsatsiz: 404), `start` (404). Sinfdan chiqarilgan o'quvchining OCHIQ urinishi
(vaqti o'tmagan) `save-answer`/`submit`/resume (`start`) bilan davom etadi; yangi urinish boshlab bo'lmaydi.

**Natijalar.** `GET /api/results/test/{id}/?class=<id>` va `/export/?class=` natija va `summary`ni sinf a'zolariga
cheklaydi; begona/mavjud bo'lmagan/noto'g'ri sinf `400 invalid_class`. `rank` BUTUN reyting bo'yicha qoladi.
Javobda `by_class` (`class_id, name, students, attempts, avg_percentage, max_percentage`; faqat urinishi borlar,
filtrga bog'liq emas), `/results/stats/` da `per_class` (`id, name, students, attempts, avg_percentage`; oxirgi 50).
Eksportda "Sinf" ustuni (faqat so'rovchining sinflari, vergul bilan). Studentga sinf ma'lumoti hech qayerda ochilmaydi.

**Bildirishnomalar** (`safe_notify_many`, bulk, dublikatsiz — (user, kind, link) bo'yicha):
`test_assigned` "Yangi test: «<nom>»" (body "Sinf: A, B. Davomiyligi: N daqiqa.", link `/student/tests/<id>`) —
test faollashganda, faol testga sinf qo'shilganda (faqat yangi sinflar) va sinfga o'quvchi qo'shilganda (har faol test
uchun, <=10); `class_added` "Siz «<sinf>» sinfiga qo'shildingiz" (body "O'qituvchi: <ism>", link `/student`).

`DELETE /api/users/{id}/`: sinf egasi `409 user_has_data`; o'quvchi o'chirilsa a'zoliklari ketadi.

## Fanlar (subjects)

`POST` — admin va teacher; `PUT/PATCH/DELETE` — faqat admin. Nom katta-kichik harfsiz unikal.

## Avatar va media

Avatar `PUT/PATCH /api/auth/profile/` (multipart, maydon `avatar`): JPEG/PNG/GIF/WEBP, <= 5 MB, Pillow tekshiruvi.
Eski avatar fayli almashtirilganda diskdan o'chirilmaydi (tozalash kerak bo'lsa — alohida cron). `manage.py test`
`MEDIA_ROOT` ni vaqtinchalik papkaga yo'naltiradi va jarayon tugaganda o'chiradi (real `media/` ga yozilmaydi).

## Prod tekshiruvi

```powershell
$env:DJANGO_DEBUG='0'; $env:DJANGO_SECRET_KEY='<50+ belgi>'; $env:DJANGO_ALLOWED_HOSTS='example.com'
$env:DJANGO_SECURE_SSL_REDIRECT='1'; $env:DJANGO_SECURE_HSTS_SECONDS='31536000'
.\venv\Scripts\python.exe manage.py check --deploy
```

## PDF eksport shrifti

`apps/results/export.py` `PDF_FONT_CANDIDATES` ro'yxatidagi birinchi mavjud TTF shriftni ishlatadi (Arial,
Segoe UI, Calibri, DejaVu Sans, Liberation Sans, ...). Hech biri topilmasa Helvetica'ga tushadi va WARNING log
yoziladi (oʻ/gʻ va kirill harflar chiqmaydi). Linuxda: `apt install fonts-dejavu-core`.

## PROD CHECKLIST

Statik fayllar: `.\venv\Scripts\python.exe manage.py collectstatic --noinput` (`STATIC_ROOT = backend/staticfiles`;
nginx `/static/` ni shu papkadan beradi).

Requirements: `requirements.txt` — aniq pin qilingan runtime paketlar; `requirements-dev.txt` — + ruff;
`requirements-prod.txt` — + `gunicorn` (faqat Linux; masalan `gunicorn config.wsgi:application --workers 3`).

- [ ] `DJANGO_DEBUG=0` (default `1` — faqat dev uchun!)
- [ ] `DJANGO_SECRET_KEY` — 50+ belgili tasodifiy kalit (aks holda ishga tushmaydi)
- [ ] `DJANGO_ALLOWED_HOSTS=exam.example.com`
- [ ] `DJANGO_CORS_ALLOWED_ORIGINS=https://exam.example.com` (frontend manzili)
- [ ] Reverse proxy ortida: `DJANGO_BEHIND_PROXY=1` va `DJANGO_NUM_PROXIES=<proxylar soni>` (nginx = 1)
- [ ] HTTPS: `DJANGO_SECURE_SSL_REDIRECT=1`, `DJANGO_SECURE_HSTS_SECONDS=31536000` (avval kichik qiymat bilan sinang)
- [ ] `manage.py check --deploy` toza
- [ ] Media (`backend/media/`, savol rasmlari va avatarlar): prodda Django emas, nginx beradi (`location /media/`);
      `urls.py` da `static()` faqat `DEBUG=1` da ulanadi
- [ ] Redis/Memcached cache: bir nechta gunicorn worker bo'lsa throttle hisoblagichi umumiy bo'lishi shart
      (default `LocMemCache` har worker uchun alohida -> limit worker soniga ko'payadi)
- [ ] PostgreSQL tavsiya etiladi: SQLite faqat bitta yozuvchi (parallel imtihon topshirish yuki ostida
      `database is locked` xavfi; hozirgi IMMEDIATE+WAL sozlamasi buni yumshatadi, lekin yo'qotmaydi)
- [ ] nginx: `client_max_body_size 6m;` (Excel import 5 MB, rasm 5 MB), `proxy_set_header X-Forwarded-For
      $remote_addr;` (mijozning o'z sarlavhasini ustiga yozing) va `X-Forwarded-Proto $scheme;`
- [ ] Cron: `manage.py flushexpiredtokens` (kuniga bir marta)
- [ ] Cron: `manage.py close_expired_attempts` (har 5 daqiqada): vaqti o'tib qaytib kirmagan o'quvchilarning ochiq urinishlarini hisoblab yopadi
  (zaxira sifatida natija ko'rinishlari ham buni lazy bajaradi, lekin cron natijalarni o'z vaqtida beradi)
- [ ] `/admin/` URL ni almashtiring yoki nginx'da IP bilan cheklang (`config/urls.py`)
- [ ] PDF shrifti: Linuxda `apt install fonts-dejavu-core`
- [ ] Zaxira nusxa: baza va `media/`

## Test sozlamalari: to'liq ekran

`Test.require_fullscreen` (bool, default `false`): o'qituvchi yaratish/tahrirlashda belgilaydi; test `active`/`completed`
bo'lgach o'zgartirib bo'lmaydi (boshqa qulflangan maydonlar bilan bir xil `400`). Student `start` javobida
`test.require_fullscreen` bor; test ro'yxati/detailida ham ko'rinadi. To'liq ekrandan chiqishni frontend mavjud
`POST /api/tests/{id}/tab-switch/` orqali yuboradi (alohida endpoint yo'q; hisob `tab_switches` ga qo'shiladi).
