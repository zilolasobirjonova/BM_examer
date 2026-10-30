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
| `DJANGO_THROTTLE_PASSWORD_RESET` | `30/min` | actor bo'yicha (`POST /users/{id}/reset-password/`) |
| `DJANGO_THROTTLE_BULK_USERS` | `10/min` | actor bo'yicha (`POST /users/bulk-students/`) |
| `DJANGO_THROTTLE_DUPLICATE` | `30/min` | foydalanuvchi bo'yicha (test/savol nusxalash) |
| `EXAM_LEAVE_LIMIT` | `2` | 1..10: imtihon oynasidan shuncha marta chiqilganda urinish avtomatik yakunlanadi (yaroqsiz qiymat -> ishga tushmaydi) |
| `EXAM_LEAVE_LIMIT` | `2` | 1..10: imtihon oynasidan shuncha marta chiqilganda urinish avtomatik yakunlanadi (yaroqsiz qiymat -> ishga tushmaydi) |
| `DATABASE_URL` | bo'sh (SQLite) | `postgres://user:pass@host:5432/db?sslmode=require`; qo'shimcha: `conn_max_age=600`, `conn_health_checks=1`. Maxsus belgilar parolda foizli kodlanadi (`@` -> `%40`). Bo'sh bo'lsa SQLite (IMMEDIATE+WAL) |
| `SENTRY_DSN` | bo'sh (o'chiq) | Berilsa va `sentry-sdk` o'rnatilgan bo'lsa Sentry yoqiladi (`send_default_pii=False`, parol/token/Authorization `before_send` da tozalanadi) |
| `SENTRY_TRACES_SAMPLE_RATE` | `0` | 0..1 |
| `SENTRY_ENVIRONMENT` | `production` | Sentry environment nomi |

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
| `import` | `POST /api/questions/import/`, `POST /api/tests/<id>/questions/import-word/`, `POST /api/questions/import-word/` | `10/min` | foydalanuvchi |
| `teacher_request` | `POST /api/auth/request-teacher/` | `5/min` | foydalanuvchi |
| `password_reset` | `POST /api/users/{id}/reset-password/` | `30/min` | foydalanuvchi (actor) |
| `bulk_users` | `POST /api/users/bulk-students/` | `10/min` | foydalanuvchi (actor) |
| `duplicate` | `POST /api/tests/{id}/duplicate/`, `POST /api/questions/{id}/duplicate/` | `30/min` | foydalanuvchi |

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

## Word (.docx) import

`POST /api/tests/<id>/questions/import-word/` (yoki `/api/questions/import-word/` + `test_id|bank_id`), `GET /api/questions/import-word/template/`.
Ruxsat, draft cheklovi (409), atomiklik, limitlar (5 MB, 1000 savol) va xato formati Excel import bilan bir xil; xato `row` = savol tartib raqami.
Parser: `apps/tests_app/word_import.py` (toza `parse_questions_paragraphs`), format qoidalari modul docstring'ida. Word EKSPORT fayli (savol `N. matn (X ball)`, `A) ...`, "Javoblar kaliti") ham o'qiladi. Rasmlar import qilinmaydi.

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

## Parolni tiklash va ommaviy yaratish

Email/SMTP YO'Q (qaror): parolni tiklash admin/o'qituvchi tomonidan **vaqtinchalik parol** berish orqali.

**Oqimlar.**
1. FAQAT admin (istalgan, o'zidan boshqa; o'qituvchi -> `403`) `POST /api/users/{id}/reset-password/`
   (bodysiz) -> `200 {username, full_name, temporary_password, must_change_password: true}`. Parol bir marta ko'rsatiladi.
2. Foydalanuvchi vaqtinchalik parol bilan kiradi (`login` javobida `user.must_change_password=true`) va faqat
   `POST /api/auth/change-password/` (`old_password` = vaqtinchalik) bilan yangisini qo'yadi (yangi parol vaqtinchalikdan
   farq qilsin); javobda yangi `access`+`refresh`, bayroq `false` bo'ladi.
3. Admin ommaviy ro'yxat/yagona akkaunt yaratganda ham xuddi shunday: `must_change_password=true` + vaqtinchalik parol.

**Majburlash — autentifikatsiya qatlamida** (`apps/accounts/authentication.py`, `DEFAULT_AUTHENTICATION_CLASSES`):
`must_change_password=true` foydalanuvchi BARCHA endpointlarda `403 {"detail": "Davom etishdan oldin parolni almashtiring.",
"code": "password_change_required"}` oladi, faqat `POST /auth/change-password/`, `GET /auth/profile/`, `POST /auth/logout/`
dan tashqari (refresh/login/register autentifikatsiyasiz — tegilmaydi). Tekshiruv yo'l matni bo'yicha emas, `url_name` +
HTTP metodi bo'yicha (trailing slash/query/prefiks bilan aylanib o'tib bo'lmaydi; `PUT /auth/profile/` ham bloklanadi).
Test marshrutlarning HAMMASINI 5 ta metod bilan yurgizadi, shuning uchun yangi endpoint qo'shilsa ham himoyalangan.

**Tiklash tafsilotlari.** Parol: `secrets` bilan 10 belgi, kamida 1 katta/kichik harf va raqam, chalkash belgilarsiz
(`0 O 1 l I` yo'q), Django validatorlaridan o'tadi. Tiklashda foydalanuvchining BARCHA refresh tokenlari blacklist, va
tiklashdan oldin berilgan ACCESS tokenlar ham yaroqsiz (`iat < password_reset_at` -> 401). Izi: `password_reset_at`,
`password_reset_by` (Django admin'da faqat o'qish; `GET /api/users/` da `password_reset_at` va `password_reset_by`
(username) — endpoint faqat admin uchun). Xatolar: admin o'zini tiklasa `400 cannot_reset_self`; nofaol foydalanuvchi
`400 user_inactive`; o'qituvchi uchun begona/mavjud bo'lmagan/student bo'lmagan maqsad `404` (mavjudligi oshkor
bo'lmaydi); student `403`. Foydalanuvchiga bildirishnoma YUBORILMAYDI (parol uzatiladigan kanal emas).
Throttle: `password_reset` (`30/min`, actor bo'yicha).

**Xavfsizlik qarorlari.** Ochiq parol faqat javob tanasida: log, DB (faqat hash), admin, bildirishnoma, xato
xabarlarida yo'q. Parolli barcha javoblarda `Cache-Control: no-store`. Hash tranzaksiyadan TASHQARIDA hisoblanadi
(SQLite yozish qulfi ~1 s ushlanmasin).

**Yagona yaratish** — `POST /api/users/` (faqat admin): `{username, first_name?, last_name?, email?, phone?, role:
admin|teacher|student, password?}` -> `201` foydalanuvchi + `temporary_password` (FAQAT parol berilmaganda; berilgan parol
qaytarilmaydi). Har ikki holatda `must_change_password=true`. Username: 3-30 belgi, lotin harf/raqam/`.`/`_`/`-`
(katta-kichik harfsiz unikal; email ham). `is_staff/is_superuser` tanadan olinmaydi; `teacher_request` bo'sh.

**Ommaviy o'quvchi yaratish** — `POST /api/users/bulk-students/` (admin va teacher; multipart):
- `file` (.xlsx yoki .csv, <= 2 MB). 1-qator sarlavha, ustunlar tartibsiz va katta-kichik harfsiz: `full_name`
  (majburiy), `username` (ixtiyoriy). CSV: UTF-8 (BOM ixtiyoriy), ajratgich `,` yoki `;` avtomatik. XLSX: openpyxl,
  `check_xlsx_safety` (zip-bomb himoyasi) bilan. Bo'sh qatorlar o'tkaziladi; xato xabarlaridagi `row` — fayldagi qator raqami.
- `class_id` (ixtiyoriy): hammasi shu sinfga qo'shiladi (`apps/classes/services.add_students`, bulk; `class_added`
  bildirishnomalari mavjud mantiq bilan). Butun endpoint (va `template/`) FAQAT admin: o'qituvchi `403`; mavjud bo'lmagan
  sinf `400 invalid_class`.
- `name_order`: `last_first` (default, "Karimov Azizbek") | `first_last`. Bitta so'z bo'lsa `first_name`.
- `response`: `json` (default) | `xlsx`.
- Natija **atomik**: bitta qator xato bo'lsa hech narsa yaratilmaydi, `400 {detail, code: "import_errors", errors:
  [{row, errors: [..]}]}`. Formula-injection: `=`, `+`, `-`, `@` bilan boshlanuvchi `full_name`/`username` (va Excel
  formula katagi) qator xatosi. Berilgan username band/takror/noto'g'ri formatda bo'lsa qator xatosi (jimgina o'zgartirilmaydi).
- Username avto-generatsiya (bo'sh bo'lsa): ism ASCII ga translit qilinadi (`oʻ`/`gʻ` va barcha apostroflar -> `o`/`g`;
  kirill: `ў->o қ->q ғ->g ҳ->h ш->sh ч->ch ё->yo ю->yu я->ya ы->i э->e ж->j х->x ц->ts`, `ъ ь` tushadi), kichik harf,
  `familiya.ism` (masalan "Oʻrinova Dilnoza" -> `orinova.dilnoza`), <= 30 belgi, band bo'lsa (DB'da katta-kichik harfsiz
  yoki fayl ichida) `.2`, `.3`... qo'shimcha. Berilgan username'lar avval band qilinadi, keyin avtomatiklar.
- Muvaffaqiyat `201`: json -> `{created, class_added, accounts: [{row, full_name, username, temporary_password}]}`;
  xlsx -> fayl (`Content-Disposition: attachment; filename="oquvchilar_<sana>.xlsx"`, `X-Created-Count`; varaq
  "Akkauntlar": izoh qatori, keyin `№, F.I.Sh., Login, Vaqtinchalik parol, Sinf`; hujayralar `safe_cell` bilan).
  Ikkalasida `Cache-Control: no-store`; parollar serverda saqlanmaydi. Throttle: `bulk_users` (`10/min`).
- Shablon: `GET /api/users/bulk-students/template/` (xlsx; `full_name`, `username` + 2 namuna).
- Yaratilgan o'quvchi: `role=student`, `must_change_password=true`, email bo'sh.

**Amaliy limit: <= 100 qator/so'rov (`bulk.MAX_ROWS`), ko'prog `400 too_many_rows`.** Sababi: parol hash'i standart
PBKDF2 (Django 5.2: 1 000 000 iteratsiya) — bu mashinada o'lchandi: 1 ta hash ~1.4 s; `ThreadPoolExecutor` (2 yadro,
hashlib GIL'ni bo'shatadi) bilan samarali ~0.85 s/hash. Ya'ni 100 qator ~1.5-2.5 daqiqa, 500 qator 7-12 daqiqa
bo'lar edi (HTTP timeout). Hash'ni sust (kam iteratsiyali) qilish — xavfsizlik uchun tanlanmadi. Prodda
`gunicorn --timeout 300` va nginx `proxy_read_timeout 300` qo'ying (100 qator uchun); aks holda so'rov 30 s da
uzilishi mumkin. Katta sinfni 50-100 talik fayllarga bo'ling. Tezroq hash kerak bo'lsa (kelajak): vaqtinchalik parol
uchun alohida arzonroq hasher + login'da avtomatik yangilash (Django `must_update`) — hozir qilinmadi.

## Foydalanuvchi o'chirish va oxirgi admin

`DELETE /api/users/{id}/`: foydalanuvchi test/savol banki yaratgan yoki urinishlari bo'lsa
`409 user_has_data` (nofaol qiling: `is_active=false`). Oxirgi faol `role=admin` ni o'chirish, nofaol qilish
yoki rolini tushirish `409 last_admin`. Admin o'zini o'chira olmaydi (`cannot_delete_self`).

## Natijalar: to'g'ri javoblarni ochish va reyting

- Test `complete` qilinganda uning HAMMA ochiq urinishlari avtomatik topshiriladi (`finished_at <= deadline`);
  keyin `save-answer`/`submit`/`tab-switch` -> `409 test_not_active`, natijalar o'zgarmaydi.
- Natija ko'rsatish rejimi (FR-TEST-6): teacher tanlagan `show_results` (`score_only` | `correct_answers` | `detailed`)
  urinish topshirilishi bilanoq DARHOL student ko'radigan natijaga qo'llanadi (`max_attempts` 0, 1 yoki >1 bo'lishidan
  qat'i nazar; test `completed` bo'lishini kutilmaydi). `answers_locked` shartnoma mosligi uchun qoldirilgan va DOIM
  `false`; `reveal_condition` endi yuborilmaydi. `score_only` da savollar/`correct_answers` yashirin. Teacher/admin doim to'liq.
- `GET /api/results/leaderboard/{test_id}/`: studentga boshqalarning ismi `A. K.`, username `a***` ko'rinishida
  maskalanadi (`is_me` qatori to'liq); teacher/admin hammani to'liq ko'radi.

## Bildirishnomalar (`apps/notifications`)

- Model `Notification`: `user` (FK, CASCADE), `kind` (`teacher_request_approved` | `teacher_request_rejected` |
  `answers_revealed` | `test_assigned` | `class_added`), `title` (<=200), `body` (<=500, bo'sh mumkin), `link` (<=200; faqat `/` bilan boshlanuvchi
  ichki yo'l, `http://...`, `//...` rad etiladi), `is_read`, `created_at`. Tartib: yangisi birinchi.
  Indeks `(user, is_read, -created_at)` — `unread-count` bitta indeksli COUNT.
- API (faqat autentifikatsiyalangan, faqat O'Z bildirishnomalari; boshqasiniki 404): `GET /api/notifications/`
  (sahifalangan, `?is_read=true|false`; javobga `unread_count` qo'shilgan: foydalanuvchining O'QILMAGAN JAMI, sahifa va
  `?is_read` filtridan mustaqil, +1 COUNT so'rov), `GET /api/notifications/unread-count/` -> `{"count": N}`,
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
uziladi. Test egasi (teacher yoki admin) istalgan MAVJUD sinfni tayinlay oladi (egalik cheklovi yo'q; a'zolarni o'zgartirish
esa yo'q); mavjud bo'lmagan id -> `400 assigned_classes` ("Sinf topilmadi.").
`draft` va `active` testda `access`/`assigned_classes` o'zgartirish mumkin (active da ikkala yo'nalish ham);
`completed` da `400` (PATCH) / `409 test_completed` (`/assign/`). Faollashtirishda `classes` testda sinf bo'lmasa
`400 no_assigned_classes`.

**API** (hammasi autentifikatsiyalangan; xatolar `{detail, code}`):
- `GET /api/classes/`, `GET /api/classes/{id}/` — admin va teacher HAMMA sinflarni ko'radi (teacher: faqat o'qish,
  `can_edit=false`; `?owner=` filtri). `POST`, `PUT/PATCH`, `DELETE` sinf va barcha a'zolik yozuvlari (`students/` POST,
  `students/{id}/` DELETE, `students/remove/`) FAQAT admin (teacher `403` — o'z "9-A" sinfi bo'lsa ham). `students/` GET
  va `summary/` (jamlama + sertifikat) teacher uchun ham ochiq (o'qish). `?search=`, `?ordering=name|created_at|students_count`. Student: faqat a'zo sinflari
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
uchun, <=10); `class_added` "Siz «<sinf>» sinfiga qo'shildingiz" (body "Qo'shdi: <ism>" — a'zoni qo'shgan admin, link `/student`).

`DELETE /api/users/{id}/`: sinf egasi `409 user_has_data`; o'quvchi o'chirilsa a'zoliklari ketadi.

## Fanlar (subjects)

Foydalanuvchi qarori (2026-10-30, TZ dagi eski FR-SUBJ-2 "teacher fan CRUD" o'rniga): `POST`, `PUT/PATCH`, `DELETE` — FAQAT admin (teacher va student `403`, anonim `401`); o'qish (`GET`) — har qanday
autentifikatsiyalangan (admin, teacher, student).
Fan testlarda (yoki savol banklarida) ishlatilsa `DELETE` -> 409 `subject_in_use`. Nom katta-kichik harfsiz unikal.

## Avatar va media

Avatar `PUT/PATCH /api/auth/profile/` (multipart, maydon `avatar`): JPEG/PNG/GIF/WEBP, <= 5 MB, Pillow tekshiruvi.
Eski avatar fayli almashtirilganda diskdan o'chirilmaydi; yetim fayllarni `manage.py cleanup_media` tozalaydi (pastdagi "Bosqich 11a"). `manage.py test`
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
- [ ] Zaxira nusxa: `manage.py backup_db` (cron) + `media/` papkasi (Bosqich 11a bo'limi)
- [ ] `DATABASE_URL` (PostgreSQL) va `requirements-prod.txt` (psycopg, sentry-sdk, gunicorn)
- [ ] Namunalar: ildizdagi [`deploy/`](../deploy/README.md) (docker-compose, nginx, Dockerfile) — SINALMAGAN

## Test sozlamalari: to'liq ekran

`Test.require_fullscreen` (bool, default `true`): to'liq ekran HAR DOIM majburiy; API'da faqat o'qiladi (yozishda e'tiborga
olinmaydi, qulf xatosi ham yo'q). Migratsiya `0008` barcha mavjud testlarni `true` qiladi. Student `start` javobida
`test.require_fullscreen` bor. Majburlash FAQAT frontendda (brauzer to'liq ekranni qo'llab-quvvatlamasa — iPhone Safari —
talab o'tkazib yuboriladi); backend to'liq ekransiz holat uchun to'siq qo'ymaydi. To'liq ekrandan chiqishni frontend mavjud
`POST /api/tests/{id}/tab-switch/` orqali yuboradi (alohida endpoint yo'q; hisob `tab_switches` ga qo'shiladi).

## Qurilma nazorati (bitta urinish — bitta qurilma)

Mijoz har brauzer profili uchun DOIMIY tasodifiy `X-Device-Id` yuboradi (1-64 belgi: harf, raqam, `. _ : -`;
yaroqsiz format `400 invalid_device_id`). CORS'da `x-device-id` ruxsat etilgan (`CORS_ALLOW_HEADERS`).
`TestAttempt.device_id` (bo'sh = eski/bog'lanmagan urinish) va `device_switches` (ko'chirishlar soni).

- `POST /api/tests/{id}/start/`: yangi urinishda `device_id` yoziladi. Resume (200) da header boshqa qiymat bo'lsa —
  **ko'chirish (takeover)**: `device_id` yangilanadi, `device_switches += 1`, javobda `attempt.device_taken_over: true`
  (select_for_update ichida). Bir xil qiymat (boshqa tab) — o'zgarmaydi. Header yo'q — o'zgarmaydi (orqaga moslik).
  Hali qurilmaga bog'lanmagan eski urinishga header bilan resume qilinsa — shunchaki bog'lanadi (takeover emas).
- `save-answer`, `tab-switch`, `submit`: urinishning `device_id` bo'sh bo'lmasa va header yo'q YOKI boshqa bo'lsa —
  `409 {"code": "attempt_taken_over"}` (submit ham). Tekshiruv qulf ostida (takeover bilan poyga yo'q).
  Vaqt tugagach avto-submit eski qurilmadan ham 409 olishi mumkin — yangi qurilma topshiradi.
- `finalize_attempt` / `close_expired_attempts` / test `complete` / lazy yopish qurilmaga bog'liq EMAS.
- Teacher/admin: natijalar ro'yxati (`device_switches`), `GET /api/results/attempt/{id}/` (staff), Excel/PDF ustuni
  "Qurilma almashtirish". O'quvchiga `device_id`/`device_switches` natijalarda ko'rsatilmaydi (start javobida
  faqat o'z urinishi uchun `attempt.device_switches` / `device_taken_over` bor). Django admin'da `device_id` read-only.
- Cheklov: bu to'liq himoya emas (header mijoz tomonidan beriladi; localStorage tozalansa yangi qurilma deb olinadi) —
  maqsad tasodifiy ikkilanishni to'sish va teacherga signal berish.

## Savollar tahlili

`GET /api/results/test/{id}/questions-stats/?class=<id>&ordering=error_rate|-error_rate|order` (teacher — o'z testi,
admin — hammasi, boshqasi 404, student 403; `class` — `results/test` dagi bilan bir xil, noto'g'ri bo'lsa `400 invalid_class`;
noto'g'ri `ordering` — `400 invalid_ordering`; default `-error_rate`, `error_rate` null bo'lganlar oxirida).
Faqat TUGALLANGAN urinishlar (vaqti o'tgan ochiqlari avval lazy yopiladi). Javob: `test`, `attempts`, `students`,
`questions[]`: `question_id, order, question_type, text` (<= 200 belgi, qisqartirilsa `…`), `points`, `answered_count`,
`skipped_count`, `correct_count`, `wrong_count`, `error_rate` (0-100: (xato + javobsiz) / urinishlar; urinish 0 bo'lsa
`null`), `avg_points`, `wrong_choices` (eng ko'p tanlangan NOTO'G'RI variantlar, top 3: `choice_id, text, count`; multiple'da
har variant alohida), `difficulty_label` (`error_rate >= 60` -> `hard`, `30..60` -> `medium`, `< 30` -> `easy`, `null`).
So'rovlar soni savollar soniga bog'liq emas (test bilan tekshirilgan).

## Tartib va nusxalash

- `POST /api/tests/{id}/questions/reorder/` `{"order": [question_id, ...]}` — faqat draft test (`409 test_not_draft`);
  ro'yxat testning BARCHA savollarining permutatsiyasi bo'lishi shart: takror / begona / yetishmaydigan id —
  `400 invalid_order` (xabarda aniq id'lar). Atomik (qulf ostida), `order` 1..n ga qayta yoziladi; javob `{"order": [...]}`.
  Bank uchun: `POST /api/question-banks/{id}/questions/reorder/` (draft cheklovi yo'q).
- `POST /api/questions/{id}/duplicate/` — savol (variantlari bilan) o'sha test (faqat draft, aks holda `409`) yoki bank
  OXIRIGA nusxalanadi, `201` + `QuestionSerializer`. Matn o'zgarmaydi. Rasm FAYLI nusxalanmaydi — yangi savol o'sha
  faylga havola qiladi (fayl hozir hech qachon o'chirilmaydi, shuning uchun xavfsiz). Egalik: `QuestionDetailView` bilan bir xil.
- `POST /api/tests/{id}/duplicate/` `{"title"?: str}` — faqat teacher (admin `403`; begona test `404`). Yangi DRAFT test,
  yangi avtomatik kod; sarlavha default `"<nom> (nusxa)"` (<= 200); fan/davomiylik/qiyinlik/aralashtirish/urinishlar/
  `show_results`/`require_fullscreen`/tavsif nusxalanadi. `access='code'`, sinflar TAYINLANMAYDI (xavfsiz default: nusxa
  tasodifan sinfga ko'rinmasin / bildirishnoma ketmasin). Savollar va variantlar `bulk_create` bilan (so'rovlar soni savollar
  soniga chiziqli emas). Har qanday holatdagi (draft/active/completed) testni nusxalash mumkin. `201` + `TestSerializer`.
- Throttle: ikkala duplicate uchun `duplicate` scope (`DJANGO_THROTTLE_DUPLICATE`, default `30/min`, foydalanuvchi bo'yicha).

## Bosqich 11a: prodga tayyorlik

### PostgreSQL (`DATABASE_URL`)

`DATABASE_URL=postgres://user:pass@host:5432/db?sslmode=require` berilsa PostgreSQL, bo'lmasa SQLite (IMMEDIATE + WAL
sozlamasi o'zgarmagan). Parser — `config/dburl.py` (stdlib `urllib.parse`; `dj-database-url` ATAYIN qo'shilmadi: bog'liqlik
kamroq, bizga faqat postgres kerak). Parolda maxsus belgilar foizli kodlanadi (`@` -> `%40`) va unquote qilinadi.
`conn_max_age` (default 600) va `conn_health_checks` (default 1) URL query'sida; qolgan query parametrlari (`sslmode`, ...)
`OPTIONS` ga tushadi. SQLite'ga xos sozlamalar (`transaction_mode`, `PRAGMA`) faqat SQLite tarmog'ida.
Drayver: `pip install -r requirements-prod.txt` (`psycopg[binary]`).

**Halol holat: real PostgreSQL'da SINALMAGAN** (mashinada Postgres/Docker yo'q). Parser va shartli sozlamalar unit testlar
bilan tasdiqlangan (`config/tests.py`). Migratsiyalar tekshirildi: `RunSQL` yo'q; `RunPython` (dublikatni tozalash) ORM orqali;
`Lower()` unique constraint va `CheckConstraint` PostgreSQL'da qo'llab-quvvatlanadi; `JSONField` ishlatilmagan.
`select_for_update()` `nowait`/`of` siz va outer join'siz — PostgreSQL'da to'g'ri. Tekshirish buyruqlari:

```bash
export DATABASE_URL=postgres://user:pass@localhost:5432/bm_test   # bu foydalanuvchi test bazasini yarata olishi kerak
python manage.py migrate
python manage.py test
```

### Zaxira: `manage.py backup_db [--output-dir backups] [--keep 14]`

- SQLite: `sqlite3.Connection.backup()` (onlayn, WAL-xavfsiz) -> `db-YYYYmmdd-HHMMSS.sqlite3`.
- PostgreSQL: `pg_dump -Fc` -> `db-YYYYmmdd-HHMMSS.pgdump`; parol `PGPASSWORD` env orqali (buyruq satrida YO'Q);
  `pg_dump` topilmasa aniq xato.
- `--keep N`: shu nom naqshidagi eng yangi N ta qoladi (boshqa fayllarga tegilmaydi). `backups/` git-ignored.
- `media/` papkasini alohida nusxalang (`rsync -a media/ /backup/media/`).

Cron (Linux), har kuni 03:30:
```
30 3 * * *  cd /srv/bm/backend && ./venv/bin/python manage.py backup_db --keep 14
```
Windows Task Scheduler (har kuni):
```
schtasks /Create /SC DAILY /ST 03:30 /TN "BM backup" /TR "C:\bm\backend\venv\Scripts\python.exe C:\bm\backend\manage.py backup_db"
```
Tiklash: SQLite — ilovani to'xtating, `db.sqlite3-wal`/`-shm` ni o'chirib, zaxira faylini `db.sqlite3` ga nusxalang.
PostgreSQL — `pg_restore --clean --if-exists --no-owner -d bm_examer db-....pgdump`.

### Yetim fayllar: `manage.py cleanup_media [--dry-run] [--min-age-hours 24]`

MEDIA_ROOT da hech bir `FileField/ImageField` havola qilmaydigan fayllarni topadi va o'chiradi. Symlink'larga tegmaydi,
MEDIA_ROOT dan chiqmaydi, `--min-age-hours` dan yosh fayllarga tegmaydi; oxirida son va hajm hisoboti.
**Avval `--dry-run` bilan boshlang**, ro'yxatni ko'ring, keyin haqiqiy ishga tushiring. Cron: haftada bir.

### Sentry (ixtiyoriy)

`SENTRY_DSN` berilsa va `sentry-sdk` o'rnatilgan bo'lsa yoqiladi (`config/sentry.py`); paket yo'q bo'lsa WARNING chiqadi,
ilova yiqilmaydi. `send_default_pii=False`; `before_send` request body/headers/extra/breadcrumbs'dagi `password`, `token`,
`access`, `refresh`, `temporary_password`, `Authorization`, cookie, `X-Device-Id` kabi kalitlarni `[Filtered]` qiladi.
Sanitizatsiya funksiyasi unit testlangan; **real Sentry'ga yuborish SINALMAGAN**.

### Word eksportida savol rasmlari

`GET /api/questions/export/{test_id}/?format=docx` — rasmli savollar uchun rasm savol matnidan keyin joylanadi (eni <= 12 cm,
proporsiya saqlanadi, kichik rasm kattalashtirilmaydi; WEBP -> PNG). Fayl yo'q/buzuq/5 MB dan katta bo'lsa jimgina
o'tkaziladi; hujjatga ko'pi bilan 50 ta rasm. **Excel eksportiga rasm QO'SHILMADI** (qaror: Excel savollar jadvali importga
mos qolishi kerak; rasm ustuni formatni murakkablashtiradi va import bilan aylanmaydi).


## Bosqich 4.2: backend audit tuzatishlariga moslash

**Backend kontrakti (frontend tomoni):**
- `POST /auth/register/` — `role='teacher'` yuborilsa akkaunt `student` bo'ladi va `teacher_request='pending'` (javobda bor). Profil, login `user` va `/users/` javoblarida o'qish uchun `teacher_request` (`''` | `'pending'` | `'rejected'`). `POST /auth/request-teacher/` (faqat student; 409 `already_requested`). Admin: `GET /users/?teacher_request=pending`, `POST /users/{id}/approve-teacher/` va `/reject-teacher/` (409 `no_pending_request`), `/users/stats/` da `pending_teacher_requests`. API: `src/api/{auth,users}.js`.
- `DELETE /users/{id}/`: 409 `user_has_data` (testi/banki/urinishi bor — "nofaol qiling"), 409 `last_admin` (oxirgi faol admin: o'chirish, nofaol qilish, rolini tushirish), 400 `cannot_delete_self`. Endi CASCADE yo'q.
- Student natija javoblari (`answers_locked`, `reveal_condition`, `configured_show_results`), reyting maskalash (`is_me` to'liq), fan ruxsatlari (POST/PUT/PATCH/DELETE faqat admin — foydalanuvchi qarori), tugagan testda 409 `test_not_active` — kontrakt `src/api/results.js` / `subjects.js` izohlarida; UI Bosqich 5-6 da (hozir yo'q).
- Xato xabarlari backend'dan o'zbekcha keladi; `extractApiError` ularni O'ZGARTIRMAYDI. Istisno (bitta joyda): login `no_active_account` -> "Login yoki parol noto'g'ri." (UI yorlig'i "Login"), matndagi texnik "(is_active=false)" olib tashlanadi. Kod bo'yicha qo'shimcha yo'l-yo'riq `parseApiError().hint` da (`CODE_HINTS`).

**UI qarorlari:**
- **Register:** rol "O'quvchi" yoki "O'qituvchi bo'lish uchun so'rov yuborish"; tanlansa tushuntirish ("Dastlab o'quvchi sifatida kirasiz; admin tasdiqlagach o'qituvchi bo'lasiz"). Avto-loginдан keyin `/student` va so'rov yuborilgani haqida 8 s toast.
- **Profil:** student uchun "O'qituvchi bo'lish" bloki (`''` -> so'rash tugmasi + ConfirmModal; `pending` -> "Kutilmoqda" badge, tugma yo'q; `rejected` -> "Qayta so'rash"). 409 `already_requested` xato emas: profil serverdan yangilanadi va muloyim xabar chiqadi. Teacher/admin ko'rmaydi. Forma `key={user.id}`: boshqa tab akkaunt almashtirsa eski qiymatlar qolmaydi (brauzerda topilgan xato).
- **AdminUsers:** filtr "So'rov: kutilmoqda/rad etilgan", Rol ustunida so'rov badge'i, pending qatorda "Tasdiqlash"/"Rad etish" (ConfirmModal; 409 `no_pending_request` dialogda + ro'yxat yangilanadi), tahrirlash modalida so'rov holati (faqat ko'rish), `last_admin` banner'da. O'chirish oynasi: CASCADE ogohlantirishi o'rniga "nofaol qiling"; 409 `user_has_data` dialogda va "Nofaol qilish" tugmasi (`PUT {is_active:false}`).
- **Dashboard:** `pending_teacher_requests > 0` bo'lsa e'tiborli (`stat-card--attention`) havola-karta -> `/admin/users?teacher_request=pending`.
- **Filtrlar URL query'da** (`hooks/useUrlFilters.js`, AdminUsers/AdminTests/AdminSubjects): `?search=&role=&active=&teacher_request=&ordering=&page=&page_size=`; standart qiymatlar URL'ga yozilmaydi, yaroqsiz `page`/`page_size` standartga tushadi; orqaga/oldinga/yangilash filtrlarni tiklaydi (`SearchInput` `value` prop bilan URL'ga moslashadi). Har filtr o'zgarishi tarix yozuvi qo'shadi (minus: qidiruvda ko'p yozuv; plyus: "orqaga" ishlaydi).
- **Amal ustuni:** sticky faqat <=640px (kengroq ekranda u o'rta ustunlarni, masalan rol/so'rov badge'ini yopib qo'yardi); `.row-actions` 4 tugmada 2x2 bo'lib joylashadi.
- Ilova ishga tushishida tarmoq xatosi: Windows'da "connection refused" har urinishda ~2 s oladi, shuning uchun "Serverga ulanib bo'lmadi" holati ~10 s dan keyin chiqadi (3 urinish + 0.5/1.5 s pauza).


## Bosqich 12a: sinf darajasi, oynadan chiqishda avto-yakunlash, namunaviy testlar

### Sinf darajasi (1-11)

- `User.grade_level` (1-11, `null` mumkin): faqat `role='student'` uchun ma'noli. `User.save()` boshqa rolda uni `null`
  qiladi; admin rolni o'zgartirsa (yoki o'qituvchi so'rovi tasdiqlansa) tozalanadi; admin/o'qituvchiga `null` dan
  boshqa qiymat yuborilsa `400`. DB cheklovi: `user_grade_level_1_11`.
- O'quvchi darajani O'ZI tanlaydi: `POST /api/auth/register/` (ixtiyoriy `grade_level`) va `PATCH /api/auth/profile/`
  (`grade_level`: 1-11 yoki `null` — tozalash; multipart'da bo'sh qator ham tozalaydi). Login/profil javobida `grade_level`.
- Admin: `/api/users/` (yaratish va tahrirlash) da `grade_level`. O'qituvchi sinf a'zolari ro'yxatida
  (`GET /api/classes/{id}/students/`) har a'zoda `grade_level`.
- Ommaviy import: ixtiyoriy `grade` ustuni (1-11 butun son; xato qator `import_errors` ga tushadi) va form-maydon
  `grade_level` (1-11; hamma yaratilganlarga default; ustundagi qiymat ustun; yaroqsiz -> `400 invalid_grade_level`).
  Shablon (`/users/bulk-students/template/`) da `grade` ustuni bor.
- `Test.grade_levels`: alohida `TestGradeLevel(test, level)` modeli (unique `test+level`). Bo'sh = darajaga
  cheklanmagan. `grade_levels` — `[5, 6]` ko'rinishidagi ro'yxat (1..11, takrorsiz, <= 11 ta; o'qishda saralangan).
  Draft VA active testda o'zgartirsa bo'ladi (completed — `400`). Test nusxalanganda daraja ham nusxalanadi.
- KO'RINISH QOIDASI (`student_visible_q`): `status=active` VA (`access='code'` YOKI tayinlangan sinf a'zosi) VA
  (testda daraja yo'q YOKI o'quvchi darajasi ro'yxatda). O'quvchida daraja yo'q (`null`) bo'lsa darajali testlar
  ko'rinmaydi. Ro'yxat, `by-code`, retrieve va `start` uchun bir xil; ruxsatsiz -> `404` (mavjudligi oshkor bo'lmaydi).
  `by-code` 404 matni: "Bunday kodli faol test topilmadi yoki u sizning sinfingiz/sinf darajangiz uchun emas."
  Ochiq urinishi bor o'quvchi daraja o'zgartirsa ham urinishni davom ettira oladi (resume); yangi urinish ko'rinmaydi.
- Filtr: `GET /api/tests/?grade=<1..11>` (shu darajani o'z ichiga olgan testlar); yaroqsiz -> `400 invalid_grade`.
- Darajali test faollashtirilganda/sinfga tayinlanganda faqat mos darajadagi o'quvchilarga bildirishnoma boradi.
- Natijalar: `student.grade_level` (natijalar ro'yxati, staff urinish tafsiloti) va Excel/PDF "Sinf darajasi" ustuni.

### Oynadan chiqishda avto-yakunlash

`POST /api/tests/{id}/tab-switch/` (frontend har blur/visibilitychange/to'liq ekrandan chiqishda yuboradi;
to'liq ekransiz qurilmalarda ham hisoblanadi). Har chaqiruv `tab_switches += 1`.
Limit: `EXAM_LEAVE_LIMIT` (env, 1..10, default 2; global — testga alohida sozlama yo'q).

- Limitga yetmagan: `{"tab_switches": 1, "limit": 2, "remaining": 1, "auto_submitted": false}`.
- Limitga yetgan: urinish SERVER tomonida yakunlanadi (saqlangan javoblar baholanadi, `is_completed`, `finished_at`)
  va javob: `{"detail", "tab_switches", "limit", "remaining": 0, "auto_submitted": true, "result": <submit javobi>}`.
- Yopilgan urinishda keyingi chaqiruv: `400 already_submitted` (mavjud kod). Qurilma tekshiruvi (`X-Device-Id`,
  `409 attempt_taken_over`) avvalgidek. Hammasi `select_for_update` ichida: ikki parallel chaqiruv urinishni ikki
  marta yakunlamaydi.
- `start` javobidagi `attempt.leave_limit` — mijoz qoldiq (`leave_limit - tab_switches`) ni ko'rsata oladi.
- `TestAttempt.submit_reason`: `manual` (qo'lda), `timeout` (vaqt tugadi: cron/lazy yopish yoki deadline'dan keyingi
  submit/chiqish), `leave_limit` (oynadan chiqdi), `test_closed` (o'qituvchi testni yakunladi), `''` (eski urinishlar).
  Student ham o'z natijasida, teacher/admin natijalar ro'yxati, urinish tafsiloti va Excel/PDF eksportida ko'radi.
- Eski ochiq urinishda `tab_switches` allaqachon limitdan oshgan bo'lsa, keyingi chiqishda darhol yakunlanadi.

**Halol cheklov:** brauzer faqat SHU qurilmadagi oyna/tab/to'liq ekrandan chiqishni aniqlay oladi. Boshqa qurilma
(telefon) yoki AI vositalaridan foydalanishni aniqlab bo'lmaydi. Yolg'on ijobiy holatlar ham bor: tizim
bildirishnomasi yoki pop-up oynalari fokusni olishi mumkin. Mijoz kodini o'zgartirgan foydalanuvchi hodisani umuman
yubormasligi ham mumkin — bu qo'shimcha to'siq, to'liq himoya emas.

### Namunaviy testlar: `manage.py seed_sample_tests [--teacher oqituvchi] [--activate]`

8 fan (Matematika, Ona tili, Ingliz tili, Fizika, Kimyo, Biologiya, Tarix, Informatika) bo'yicha sinf
darajalariga mos 24 ta test, har birida 10 ta savol (single/multiple/true_false), o'zbek tilida. Ma'lumot
`apps/tests_app/sample_data.py` da (buyruq faqat o'qib yaratadi). O'qituvchi nomidan yaratiladi (berilmasa — birinchi
faol o'qituvchi; topilmasa aniq xato). Testlar `draft` holatda; `--activate` bilan yangi yaratilganlari faollashadi.
IDEMPOTENT: (`title`, o'qituvchi) bo'yicha mavjud test o'tkazib yuboriladi. Fanlar `get_or_create` (nom katta-kichik
harfsiz). Savollar mazmunini ishlatishdan oldin o'qituvchi ko'zdan kechirgani ma'qul.

```powershell
cd backend
.\venv\Scripts\python.exe manage.py seed_sample_tests --teacher oqituvchi --activate
```

## Bosqich 13a: kasr ball, til darajasi, aralashtirish standart, olimpiada testlari

### Kasr ball (Decimal)

- `Question.points` — `DecimalField(max_digits=6, decimal_places=2, default=1)`: **0.1 .. 100**, ko'pi bilan 2 ta kasr
  belgi (DB cheklovi `question_points_gte_0_1` + model validatorlari + serializer: `0.05` -> `400`, `0.955` -> `400`,
  `0.9` -> `201`). Eski butun ballar saqlangan (`1` -> `1.00`).
- `TestAttempt.score` va `Answer.points_earned` — `DecimalField(max_digits=10, decimal_places=2)`.
- Ball hisobi FAQAT `Decimal` arifmetikasi (float YO'Q): `10 x 0.9 + 10 x 1.5 + 10 x 2.6 = 50.00` aynan; 3 ta 0.9 + 1 ta
  2.6 = `5.30` (float'da `5.300000000000001` chiqardi). `max_score` = savollar ballari yig'indisi (Decimal).
- `percentage = score / max_score * 100`, `ROUND_HALF_UP` bilan **2 ta kasr belgigacha** (`5.3 / 50 -> 10.6`,
  `1/3 -> 33.33`). Foiz Decimal'da hisoblanib `FloatField` ga yoziladi (reyting tartibi/agregatlar uchun; mavjud format
  saqlangan — 1 ta belgiga yaxlitlanmaydi).
- **JSON'da ball RAQAM** (satr emas): `REST_FRAMEWORK['COERCE_DECIMAL_TO_STRING'] = False` (butun loyihada izchil).
  DRF JSON kodlovchisi `Decimal` ni `float(Decimal)` qiladi; `Decimal` (2 belgigacha) -> float -> JSON aylanishi
  `0.9`, `1.5`, `2.6`, `5.3` ni aynan shunday beradi (`0.9000000001` kabi shovqin yo'q — testlar tekshiradi).
  Butun qiymat `50.0` yoki `50` bo'lib kelishi mumkin — JS uchun farqi yo'q (`50.0 === 50`).
- Ta'sirlangan javoblar: savol `points`; `start` savollari; natija (`score`, `max_score`, `points`, `points_earned`);
  `/results/my/`, `/results/test/{id}/` (`summary.max_score`), leaderboard `score`, savollar statistikasi
  (`points`, `avg_points`).
- Test faollashtirilganda jami ball `> 0` bo'lishi shart (aks holda `400 zero_max_score`; amalda savol min. 0.1).
- Excel natijalar eksporti: `Ball` / `Maks. ball` / `Foiz (%)` — SON hujayralar (`float`), format `0.0#`.
  PDF: ortiqcha nollarsiz matn (`50`, `5.3`). Savollar eksporti (xlsx) `points` — son; Word: `(0.9 ball)`.
- Savollar importi (Excel): `points` ustuni `0.9` ham, `0,9` (vergul) ham, `2`/`2.0` ham qabul qiladi (0.1..100,
  <= 2 ta kasr belgi); `1e5`, `inf`, `nan`, `0.05`, `2.555` — qator xatosi.
- Seed (`seed_sample_tests`) `points=1` bilan ishlaydi.

### Til darajasi (A1..C1)

`LANGUAGE_LEVELS = ('A1', 'A1+', 'A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+', 'C1')` (tartib shu; `apps.accounts.models`).
Frontend uchun alohida GET endpoint YO'Q — ro'yxat doimiy, mijozda saqlanadi.

- `Test.language` (`''` | `en` | `ru`) va `Test.language_level` (`''` yoki yuqoridagi daraja). Qoida: `language_level`
  berilsa `language` ham shart (aks holda `400`, maydon `language_level`); DB cheklovi
  `test_language_level_needs_language`. Draft va active testda o'zgartirsa bo'ladi, completed -> `400`. Nusxalanadi.
- `User.english_level` / `User.russian_level` (`''` = tanlanmagan): faqat `role='student'` uchun ma'noli;
  `User.save()` boshqa rolda tozalaydi. Profil (`PATCH /auth/profile/`), ro'yxatdan o'tish, admin `PATCH/POST /users/`,
  login/profil javobi: o'qish+yozish; yaroqsiz qiymat -> `400` maydon xatosi; `''` bilan tozalanadi; teacher/admin
  uchun `''` dan boshqa qiymat `400`.
- QAROR (2026-10-24): til darajasi KO'RINISHNI CHEKLAMAYDI. O'quvchi darajani tanlashi shart emas: olimpiada testlari
  (Ingliz/Rus tili A1..C1) hamma o'quvchiga ko'rinadi, daraja esa faqat test belgisi va filtri (`?language_level=`).
  `User.english_level/russian_level` maydonlari qoladi (admin ko'radi), lekin ko'rinish va bildirishnomaga ta'sir
  qilmaydi. `by-code` 404 matni: "Bunday kodli faol test topilmadi yoki u sizning sinfingiz/sinf darajangiz uchun emas."
- Filtrlar: `GET /api/tests/?language=en|ru` (`400 invalid_language`), `?language_level=A1..C1`
  (`400 invalid_language_level`; katta-kichik harf farqlanadi).
- Bildirishnomalar (`test_assigned`): sinf darajasi (`grade_level`) bo'yicha filtrlanadi, til darajasi bo'yicha EMAS.
- Natijalar (staff): `student.english_level` va `student.russian_level` (natijalar ro'yxati, urinish tafsiloti);
  eksportda "Til darajasi" ustuni (test tiliga mos o'quvchi darajasi; til testi bo'lmasa bo'sh).
- Ommaviy import: ixtiyoriy `english_level`, `russian_level` ustunlari (katta-kichik harfsiz; yaroqsiz -> qator xatosi);
  shablonda bor. Django admin: ikkala maydon (ro'yxat, filtr, forma) va `Test.language/language_level`.

### Aralashtirish standart

`Test.shuffle_questions` va `shuffle_choices` default `True`. Mavjud xatti-harakat saqlangan: tartib har urinishga
o'ziniki (`random.Random(f'q:{attempt.id}')` / `f'c:{attempt.id}:{question.id}'`), davom ettirganda (resume) o'zgarmaydi,
`true_false` variantlari aralashmaydi. Data-migratsiya `0007_aralashtirish_standart_data`: faqat `draft` YOKI
urinishi yo'q `active` testlarda `True` qiladi; urinish ketayotgan/o'tgan va `completed` testlarga TEGMAYDI.

### Olimpiada testlari: `manage.py seed_olympiad_tests [--teacher oqituvchi] [--activate] [--only math|english|russian]`

Ma'lumot (faqat Python): `apps/tests_app/olympiad_data/{math,english,russian}.py` — `MATH = {1..11: [30 item]}`,
`ENGLISH`/`RUSSIAN = {'A1', 'A1+', ..., 'C1': [30 item]}`. Item: `{'text', 'choices': [4 ta], 'answer': 0..3,
'formula': bool (ixtiyoriy)}`; tartib: 1-10 oson, 11-20 o'rta, 21-30 qiyin.

- HAR FANGA HAR SINFGA (1-11) bittadan test, jami 33 ta: "Olimpiada: Matematika (N-sinf)", "Olimpiada: Ingliz tili
  (N-sinf)" (`language='en'`), "Olimpiada: Rus tili (N-sinf)" (`language='ru'`), hammasida `grade_levels=[N]`. Til
  fanlarida daraja sinfga qarab (`olympiad_validation.GRADE_LANGUAGE_LEVEL`): 1-2 A1, 3 A1+, 4 A2, 5 A2+, 6 B1, 7 B1+,
  8 B2, 9 B2+, 10-11 C1; bir darajadagi sinflar (1-2, 10-11) bir xil 30 savollik to'plamdan foydalanadi (alohida
  testlar). `description`: "Daraja: B1 (6-sinf). 30 savol: ...". Savol turi `single`; ball 1-10: **0.9**,
  11-20: **1.5**, 21-30: **2.6** -> jami aynan **50.00** (seed ichida tekshiriladi, aks holda tranzaksiya
  qaytariladi). 60 daqiqa, `difficulty='hard'`, `max_attempts=1`, `require_fullscreen=True`, aralashtirish (standart),
  `access='code'`, `draft` (`--activate` bilan yangi yaratilganlari faol). IDEMPOTENT: (`title`, o'qituvchi).
- Avval BARCHA ma'lumot tekshiriladi (`apps/tests_app/olympiad_validation.py`: 30 item, 4 ta bo'sh bo'lmagan
  takrorlanmaydigan variant, `answer` 0..3, matnlar takrorlanmaydi, kalitlar to'liq); xato bo'lsa nima
  yaratilmaydi va qaysi kalit/savol ekani aytiladi. To'g'ri javob indekslari notekis bo'lsa (har indeks < 4 marta)
  OGOHLANTIRISH chiqadi (xato emas). O'qituvchi: `--teacher`, aks holda `oqituvchi`, aks holda birinchi faol.

```powershell
cd backend
.\venv\Scripts\python.exe manage.py seed_olympiad_tests --teacher oqituvchi --only math
```

## Bosqich 14a: sertifikat (PDF), ommaviy tekshiruv, avtomatik zaxira

### Sertifikat: `GET /api/results/attempt/{id}/certificate/`
- Javob: `application/pdf`, `Content-Disposition: attachment; filename="sertifikat-<kod>.pdf"`. A4 landscape, o'zbek (lotin). Dizayn (Bosqich 14a-2): HAMMA UCHUN BIR XIL, jins-neytral rasmiy diplom uslubi: krem fon, qo'sh ramka (to'q ko'k + oltin), burchaklarda guilloche rosetta va romblar, tepada muhr (tishli chekka, laurel, yulduz), serif sarlavha va ism (tagida oltin chiziq), pastda rangli daraja lentasi (I oltin, II kumush, III bronza, ishtirokchi to'q ko'k — rang faqat daraja bo'yicha), sana, kod va QR. Hammasi reportlab bilan chizilgan, tashqi rasm yo'q; qora-oq printerda ham o'qiladi. Matn: "Ushbu hujjat tasdiqlaydi" / ism / test nomi / "<fan> fani bo'yicha ishtirok etgani va X / Y ball (Z%) natija ko'rsatgani uchun quyidagi daraja bilan taqdirlanadi:" (jins-neytral).
- Ruxsat: urinish egasi (student), uning testining o'qituvchisi, admin. Begona student/o'qituvchi: 404; anonim: 401.
- Tugallanmagan urinish: 409 `attempt_not_finished` (vaqti o'tgan ochiq urinish avval yopiladi, `AttemptDetailView` kabi).
- Throttle: scope `certificate`, 30/min (env `DJANGO_THROTTLE_CERTIFICATE`), foydalanuvchi bo'yicha.
- Tekshiruv kodi `TestAttempt.certificate_code`: 10 belgi, katta lotin harf + raqam, `0 O 1 I L` yo'q, `secrets` bilan; birinchi so'rovda hosil bo'ladi va o'zgarmaydi (unique, null=True; parallel so'rovda ham bitta kod). Django admin'da read-only.
- Ball ko'rinishi: o'quvchi o'z ballini HAR DOIM ko'radi (`score_only` ham ballni beradi, natija rejimi (`show_results`) faqat to'g'ri javoblarni yashiradi). Qoida bitta funksiyada: `certificate.score_visible_to_student()`. Kelajakda ball yashirin bo'lsa: PDF 403 `certificate_unavailable` ("Natijalar hali ochilmagan."), `certificate_available=false`, tekshiruv ballsiz. O'qituvchi/admin uchun bu cheklov yo'q.
- `certificate_available` (bool: tugallangan va ball ko'rinadigan) `GET /results/my/`, `GET /results/attempt/{id}/` va submit javobida.

### Daraja qoidalari (foiz, Decimal aniqligi)
| Foiz | Matn | Sarlavha |
|---|---|---|
| >= 90 | I daraja diplomi | DIPLOM |
| >= 75 | II daraja diplomi | DIPLOM |
| >= 60 | III daraja diplomi | DIPLOM |
| < 60 | Ishtirokchi sertifikati | SERTIFIKAT |

Foiz sifatida urinishda saqlangan `percentage` (2 belgigacha ROUND_HALF_UP) olinadi: 89.99 -> II, 90.00 -> I. PDF'da ko'rinadigan foiz bilan daraja doim mos.

### Ommaviy tekshiruv: `GET /api/certificates/verify/<kod>/`
- Autentifikatsiyasiz (AllowAny; noto'g'ri token bo'lsa ham ishlaydi), throttle `certificate_verify` 60/min IP bo'yicha (env `DJANGO_THROTTLE_CERTIFICATE_VERIFY`).
- Kod katta-kichik harfni farqlamaydi, bo'shliq/chiziqni qabul qiladi (`abcde-fghjk`).
- 200: `{"valid": true, "student_name", "test_title", "subject", "score", "max_score", "percentage", "degree", "issued_at"}` (ballar raqam). Maxfiylik: login/email/sinf/id CHIQARILMAYDI.
- Topilmasa yoki urinish tugallanmagan bo'lsa: 404 `{"valid": false, "detail": "Bunday sertifikat topilmadi.", "code": "certificate_not_found"}`.
- Ball yashirin bo'lsa (hozir bunday holat yo'q): 200, `valid: true`, `score/max_score/percentage/degree = null` (404 emas: sertifikat haqiqiy, faqat ball oshkor qilinmaydi).

### SITE_URL va sayt nomi
`SITE_URL` (default `http://localhost:5173`, oxirida slashsiz) — FRONTEND ommaviy manzili; QR-kod `<SITE_URL>/verify/<kod>` ga olib boradi. `SITE_NAME` (default `BM Examer`) — PDF pastidagi nom. Prodda `SITE_URL=https://exam.example.com` bering (aks holda QR localhost'ga yo'naltiradi).

### Shrift yechimi
`results/export.py` shrifti OS shriftlariga bog'liq (Windows'da Arial, Linux'da DejaVu o'rnatilgan bo'lsa) — Docker `python:slim` da shrift yo'q, shuning uchun sertifikat uchun **DejaVu Sans va DejaVu Serif (Regular + Bold) loyihaga qo'shilgan** (sarlavha, ism va test nomi — Serif; qolgan matn — Sans): `backend/assets/fonts/` (`LICENSE_DEJAVU` bilan; Bitstream Vera/DejaVu litsenziyasi erkin tarqatishga ruxsat beradi; matplotlib 3.11.2 g'ildiragidan olingan). Lotin (oʻ gʻ), kirill (Ғ Қ Ў Ҳ) qo'llaydi. Shrift yuklanmasa `export.py` shrifti ishlatiladi (ogohlantirish bilan); shriftda yo'q belgi `?` ga almashtiriladi (kvadrat chiqmaydi). Uzun ism/test nomi: avval shrift kichraytiriladi, keyin 2 qatorga o'raladi, oxirida `…` bilan qisqartiriladi.

### Avtomatik zaxira (Windows)
`deploy/windows/`: `backup_task.ps1` (`backup_db` + log + `-CopyTo` tashqi papka + `-Keep`), `install_backup_task.ps1` (Task Scheduler, har kuni 03:00; `-WhatIf`, `-Remove`), `restore_check.ps1` (oxirgi zaxirani vaqtinchalik papkada ochib tekshiradi). Batafsil: `deploy/README.md`.

## Sinf jamlama jadvali va "sinf bo'yicha 1-o'rin" sertifikati

Qoidalar bitta joyda: `apps/results/class_summary.py` (docstring). Model: `ClassFirstCertificate` (snapshot, migratsiya `results/0006`).

### `GET /api/classes/{id}/summary/?tests=1,2,3&title=...` (teacher - o'z sinfi, admin - hammasi; student 403; begona sinf 404)
- `tests` ixtiyoriy: berilsa aynan shular (tartib saqlanadi, sinfga biriktirilgan va draft emas); berilmasa sinfga biriktirilgan
  `completed` testlar (fan nomi bo'yicha). `title` - jadval sarlavhasi (standart: sinf nomi).
- Ustun = testning fani. Bir fanga ikki test tushsa: 400 `multiple_tests_per_subject` (qaysi birini olish foydalanuvchi qarori).
- Ball = shu testdagi tugallangan urinishlarning eng yaxshisi; topshirmagan -> `null` (umumiyga 0, qator `incomplete: true`).
- `percent` = total / max_total * 100 (butun, ROUND_HALF_UP). `efficiency[i]` = ustun bo'yicha barcha hozirgi o'quvchilar
  o'rtacha foizi (topshirmaganlar 0). Tartib: total kamayish, tenglikda familiya; `rank` - competition (1, 1, 3).
- Xatolar: `invalid_tests`, `test_not_in_class`, `no_tests`, `multiple_tests_per_subject` (hammasi 400).

### `GET /api/classes/{id}/summary/certificate/?tests=...&title=...&student=<id>` -> PDF (teacher/admin)
- Huquq: kamida bitta o'quvchi topshirgan va 1-o'rin totali > 0 (aks holda 409 `certificate_not_eligible`). Hamma o'quvchi
  topshirmagan bo'lsa ham beriladi (summary da `incomplete_students` ogohlantirish).
- 1-o'rinda tenglik: `student` bo'lmasa 409 `tie_for_first` (+ `first_place_student_ids`); `student` 1-o'rinda bo'lmasa 400 `student_not_first`.
- Kod 10 belgi (urinish sertifikatlari bilan bir alifbo, ikkala jadvalda unikal). Snapshot: bir xil natijaga qayta so'ralsa
  bir xil kod; ballar o'zgarsa yangi kod (eskisi o'sha paytdagi natijani ko'rsatishda qoladi).
- `GET /api/certificates/verify/<kod>/` endi `type` qaytaradi: `attempt` (avvalgidek) yoki `class_first`
  (`student_name, class_name, title, rank, score, max_score, percentage, subjects[], issued_at`; login/email/id yo'q).


## Topshiriq (TZ) bilan moslik

- **Natija ko'rsatish rejimi (FR-TEST-6, qabul mezoni a):** o'qituvchi tanlagan rejim urinish topshirilishi bilanoq
  o'quvchiga DARHOL qo'llanadi (qulf/kutish yo'q). Bir nechta urinishda o'quvchi to'g'ri javoblarni ko'rib, keyingi
  urinishda foydalanishi mumkin — bu teacher qarori; test formasida shu haqida ogohlantirish bor.
- **Fanlar (FR-SUBJ-2, foydalanuvchi qarori bilan o'zgartirilgan):** qo'shish, tahrirlash, o'chirish — FAQAT admin; teacher faqat o'qiydi; ishlatilayotgan fan 409 `subject_in_use`.
- **Oynadan chiqish:** `EXAM_LEAVE_LIMIT=2` (standart) da har tab/oyna almashtirish sanaladi va 2 ga yetganda urinish
  server tomonida avto-topshiriladi (`submit_reason=leave_limit`). Bu TZ'dan qattiqroq; ataylab tanlangan va hujjatlashtirilgan.
- **PDF eksport shrifti:** natijalar eksporti Windows'da Arial, boshqa OS'larda `backend/assets/fonts` dagi DejaVu'dan
  foydalanadi (sertifikat doim DejaVu).

## Qisqa javob (short_answer) — TZ da yo'q: qo'shimcha tur, foydalanuvchi talabi
Savol turi `short_answer`: o'quvchi javobni o'zi yozadi (son/qisqa matn), tizim `apps/results/short_answer.py` orqali avtomatik tekshiradi
(to'liq ball yoki 0). API: `POST /tests/{id}/save-answer/` `{question_id, text_answer}`; start/resume `saved_text_answers`;
savolda `accepted_answers` (faqat o'qituvchi/admin va natija rejimi ruxsat bergandan keyin). Excel `type=short_answer` + `correct` ("|" bilan
ajratilgan javoblar); Word: variantsiz "Javob: 25". Frontend: `components/exam/TextAnswer.jsx`, `components/results/ShortAnswer.jsx`.
