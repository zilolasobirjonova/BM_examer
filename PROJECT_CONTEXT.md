# BM_examer — loyiha holati (sessiya yozuvi)

Oxirgi yangilanish: 2026-10-22.

## Bajarilgan (commit qilingan)
- Bosqich 1–7: asosiy platforma (rollar, testlar, imtihon, natijalar, admin, SEO/PWA-lite).
- Bosqich 8: sinflar va testni sinflarga tayinlash.
- Bosqich 9: vaqtinchalik parol bilan tiklash (`must_change_password`), foydalanuvchi yaratish, fayldan ommaviy o'quvchi qo'shish (100 qator/so'rov).
- Bosqich 10: bitta urinish = bitta qurilma, savollar tahlili, savol/test tartibi va nusxalash, onboarding, ovozli ogohlantirish.
- Bosqich 11: PostgreSQL (`DATABASE_URL`), `backup_db`, `cleanup_media`, Sentry (ixtiyoriy), `unread_count`, deploy namunalari, Avto/Yorug'/Qorong'i tema, brend sozlamasi.
- Bosqich 12: sinf darajasi (1–11), oynadan chiqishda avto-yakunlash (2-chiqishda), `seed_sample_tests` (24 namunaviy test), pushti gulli OCH PUSHTI dizayn.

## Bu sessiyada qo'shilgan, lekin commit qilinmagan holda qolgan: Bosqich 13
**Backend 13a (tekshirilgan: 639 test OK, ruff/check toza) — commit qilinadi:**
- Ball kasr son (`Decimal`, JSON'da raqam): 0.9 / 1.5 / 2.6; foiz 2 belgigacha.
- Til darajasi: `Test.language` / `Test.language_level`, `User.english_level` / `User.russian_level` (A1, A1+, A2, A2+, B1, B1+, B2, B2+, C1); o'quvchi ko'rinish qoidasi.
- Savollarni aralashtirish STANDART yoqilgan (`shuffle_questions`, `shuffle_choices` = True); har urinishga o'z tartibi.
- Olimpiada ma'lumotlari: `backend/apps/tests_app/olympiad_data/{math,english,russian}.py` — matematika 1–11-sinf (330), ingliz tili va rus tili A1–C1 (270 + 270); validatordan o'tgan.
- `manage.py seed_olympiad_tests [--teacher oqituvchi] [--activate] [--only math|english|russian]` — har test 30 savol, 10x0,9 + 10x1,5 + 10x2,6 = 50 ball, 60 daq, 1 urinish.
- Django-admin orqali sinf o'chirish endi `class_in_use` himoyasiga bo'ysunadi.

**Frontend 13b — YARIM, tekshirilmagan, commit QILINMAGAN:** agent to'xtatilgan (foydalanuvchi so'rovi). `frontend/` ichida o'zgarishlar bor (ball formatlash, til kartalari...), lekin lint/test/build o'tkazilmagan. Davom ettirish yoki `git checkout -- frontend` bilan bekor qilish kerak.

## Keyingi sessiya uchun (tartib bilan)
1. Frontend 13b ni tugatish (kasr ball ko'rinishi/kiritishi, til darajasi UI, olimpiada belgisi, PNG ikonlarni och pushtida qayta chiqarish, `codeHints` ga `invalid_language`, `invalid_language_level`, `zero_max_score`), to'liq `npm test`.
2. `seed_olympiad_tests --teacher oqituvchi --activate` ni dev bazaga yurgizish (hali yurgizilmagan).
3. Olimpiada savollarini odam tekshiruvi (ayniqsa ingliz tili B2/B2+/C1 va rus tili savollari; agent o'zi belgilagan shubhali joylar: B2 "demanded that ... be submitted", B2 "asked whether ... could meet", B2+ dangling modifier, rus tili "килограмм яблок", "жилом/жилищном доме", ударение savollari).
4. Yakuniy regressiya (backend 639+, frontend ~1730+ test), zaxira bundle yangilash.

## Ma'lum cheklovlar
- Real fullscreen / alt+tab / Firefox / Safari sinalmagan; PostgreSQL, Docker, nginx, Sentry real muhitda sinalmagan.
- Oynadan chiqish faqat shu qurilmadagi oyna/tab/fullscreenni aniqlaydi; telefon yoki AI vositalarini aniqlab bo'lmaydi.
- Ommaviy import 100 qator/so'rov (parol hashlash sekin; prodda server timeout 300 s).
- PNG ikonlar hali to'q pushti (logo.svg och pushti).
- Namunaviy va olimpiada savollari agent tomonidan yozilgan: faqat tuzilma avtomatik tekshirilgan, faktlar odam tomonidan emas.

## Demo
Loyiha papkasidagi `DEMO_LOGINS.txt` (gitignored) — admin / oqituvchi / oquvchi1 / oquvchi2. Saytni ochish: backend `manage.py runserver 8000`, frontend `npm run dev` (5173).

## Zaxira
`git` remote yo'q (foydalanuvchida GitHub yo'q). Zaxira: `Desktop\BM_examer_ZALOHA.bundle` (`git bundle create ... --all`).
