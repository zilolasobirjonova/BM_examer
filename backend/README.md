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
| `DJANGO_BEHIND_PROXY` | `0` | `1` = `X-Forwarded-Proto: https` ga ishonish (nginx ortida) |
| `DJANGO_NUM_PROXIES` | `0` | Throttle uchun IP: 0 = faqat `REMOTE_ADDR`. Proxy ortida bo'lsa proxylar soni |
| `DJANGO_THROTTLE_LOGIN` | `10/min` | IP bo'yicha |
| `DJANGO_THROTTLE_REGISTER` | `5/min` | IP bo'yicha |
| `DJANGO_THROTTLE_PASSWORD` | `5/min` | foydalanuvchi bo'yicha (change-password) |
| `DJANGO_THROTTLE_LOGOUT` | `30/min` | IP bo'yicha |

`DJANGO_DEBUG=0` da avtomatik yoqiladi: `SESSION_COOKIE_SECURE`, `CSRF_COOKIE_SECURE`,
`SECURE_CONTENT_TYPE_NOSNIFF`.

## Throttling (429)

DRF `ScopedRateThrottle`: login, register, change-password, logout. Javob:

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
