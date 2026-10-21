# Deploy namunalari (Docker + PostgreSQL + nginx)

> **SINALMAGAN.** Bu fayllar yozilgan mashinada Docker, nginx va PostgreSQL yo'q edi. Faqat `docker-compose.yml`
> YAML sifatida tekshirilgan va `.env.example` dagi `DJANGO_*`/`SENTRY_*` nomlari `settings.py` bilan solishtirilgan.
> Birinchi ishga tushirishda xatolar chiqishi mumkin: `docker compose config`, `docker compose logs`, `nginx -t` dan foydalaning.

Tarkib: `docker-compose.yml` (postgres + backend/gunicorn + nginx), `nginx/default.conf`, `.env.example`, `../backend/Dockerfile`.

## 1. Server tayyorlash (VPS, Ubuntu/Debian)

```bash
curl -fsSL https://get.docker.com | sh
git clone <repo> /srv/bm && cd /srv/bm
```

## 2. Sozlash

```bash
cd deploy
cp .env.example .env
# .env ni tahrirlang: POSTGRES_PASSWORD, DJANGO_SECRET_KEY, DJANGO_ALLOWED_HOSTS, DJANGO_CORS_ALLOWED_ORIGINS
mkdir -p backups && sudo chown 10001:10001 backups     # backend konteyner foydalanuvchisi (uid 10001) yozishi uchun
```

## 3. Frontend build

Frontend va API bir domen ostida bo'lgani uchun nisbiy manzil yetadi:

```bash
cd ../frontend
npm ci
VITE_API_URL=/api npm run build      # -> frontend/dist (nginx shuni beradi)
```

## 4. Ishga tushirish

```bash
cd ../deploy
docker compose config            # sintaksis/o'zgaruvchilar tekshiruvi
docker compose up -d --build
docker compose ps                # hammasi healthy bo'lishi kerak
docker compose exec nginx nginx -t
docker compose exec backend python manage.py createsuperuser   # birinchi admin
```

`migrate` va `collectstatic` backend konteyner ishga tushganda avtomatik bajariladi.
Standart: nginx faqat `127.0.0.1:8080` da. Tashqi HTTPS uchun 5-qadam.

## 5. HTTPS

**Variant A: Caddy (tavsiya, avtomatik sertifikat).** Xostga Caddy o'rnating, `/etc/caddy/Caddyfile`:

```
exam.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

Bu holda zanjir Caddy -> nginx -> backend: `.env` da `DJANGO_NUM_PROXIES=2` (default shunday). HTTPS ishlagach
`DJANGO_SECURE_SSL_REDIRECT=1`, `DJANGO_SECURE_HSTS_SECONDS=300` (keyin 31536000).

**Variant B: certbot.** nginx ni to'g'ridan-to'g'ri oching (`ports: "80:80"`, `"443:443"`), `certbot` bilan sertifikat oling va
`server { listen 443 ssl; ... }` blokini qo'shing. Bu holda `DJANGO_NUM_PROXIES=1`.

## 6. Zaxira (cron)

```bash
crontab -e
30 3 * * *  cd /srv/bm/deploy && docker compose exec -T backend python manage.py backup_db --output-dir /backups --keep 14
0  4 * * 0  cd /srv/bm/deploy && docker compose exec -T backend python manage.py cleanup_media --dry-run
17 3 * * *  cd /srv/bm/deploy && docker compose exec -T backend python manage.py flushexpiredtokens
*/5 * * * * cd /srv/bm/deploy && docker compose exec -T backend python manage.py close_expired_attempts
```

Zaxiralar xostda `deploy/backups/`. Ularni boshqa serverga ko'chiring (`rsync`, S3). Media: `docker volume` `deploy_media`
(`docker run --rm -v deploy_media:/m -v $PWD/backups:/b alpine tar czf /b/media.tgz -C /m .`).
Tiklash: `docker compose exec -T db pg_restore --clean --if-exists --no-owner -U $POSTGRES_USER -d $POSTGRES_DB < backups/db-....pgdump`.
`cleanup_media` ni avval `--dry-run` bilan ko'ring, ishonch hosil qilgach `--dry-run` siz ishga tushiring.

## 7. Yangilash va rollback

```bash
cd /srv/bm && git pull
cd frontend && npm ci && VITE_API_URL=/api npm run build && cd ../deploy
docker compose exec -T backend python manage.py backup_db --output-dir /backups   # yangilashdan OLDIN
docker compose up -d --build
```

Rollback: `git checkout <oldingi-tag>`, frontend'ni qayta build qiling, `docker compose up -d --build`. Migratsiya o'zgargan
bo'lsa kodni qaytarish yetmaydi: bazani `pg_restore` bilan zaxiradan tiklang.

## 8. Eslatmalar

- **Bulk import / og'ir eksport timeout:** gunicorn `--timeout 300` va nginx `proxy_read_timeout 300s`. Oldingi proxy
  (Caddy) odatda cheklamaydi; boshqa balanser bo'lsa uning timeout'ini ham >= 300 s qiling. Excel import ~5 MB / 1000 qator
  bilan cheklangan; ommaviy o'quvchi yaratish parol hash'i tufayli sekin bo'lishi mumkin.
- **Throttle hisoblagichi** `LocMemCache`: 3 gunicorn worker'da limit ~3 barobar yumshaydi. Qat'iy limit kerak bo'lsa Redis cache.
- **Admin paneli** `/admin/` ochiq: nginx'da IP bilan cheklang yoki URL'ni almashtiring.

## 9. Xavfsizlik chek-ro'yxati

- [ ] `.env` repozitoriyda YO'Q (`.gitignore`), ruxsati `chmod 600`
- [ ] `DJANGO_SECRET_KEY` tasodifiy 50+ belgi, `DJANGO_DEBUG=0` (compose majburlaydi)
- [ ] `POSTGRES_PASSWORD` kuchli; DB porti tashqariga ochilmagan (compose'da `ports` yo'q)
- [ ] `DJANGO_ALLOWED_HOSTS` va `DJANGO_CORS_ALLOWED_ORIGINS` faqat haqiqiy domen
- [ ] HTTPS yoqilgan, HSTS bosqichma-bosqich
- [ ] `DJANGO_NUM_PROXIES` zanjirga mos (Caddy+nginx = 2, faqat nginx = 1)
- [ ] Zaxira ishlayapti VA tiklash bir marta sinalgan
- [ ] Server yangilanishlari, `ufw` (faqat 22/80/443)
- [ ] (Ixtiyoriy) `SENTRY_DSN`; `requirements-prod.txt` o'rnatilgan (Dockerfile qiladi)
