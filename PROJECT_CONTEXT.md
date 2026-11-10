# BM_examer — loyiha holati (sessiya yozuvi)

Oxirgi yangilanish: 2026-10-29.

## Bajarilgan (commit qilingan)
- Bosqich 1–7: asosiy platforma (rollar, testlar, imtihon, natijalar, admin, SEO/PWA-lite).
- Bosqich 8: sinflar va testni sinflarga tayinlash.
- Bosqich 9: vaqtinchalik parol bilan tiklash (`must_change_password`), foydalanuvchi yaratish, fayldan ommaviy o'quvchi qo'shish (100 qator/so'rov).
- Bosqich 10: bitta urinish = bitta qurilma, savollar tahlili, savol/test tartibi va nusxalash, onboarding, ovozli ogohlantirish.
- Bosqich 11: PostgreSQL (`DATABASE_URL`), `backup_db`, `cleanup_media`, Sentry (ixtiyoriy), `unread_count`, deploy namunalari, Avto/Yorug'/Qorong'i tema, brend sozlamasi.
- Bosqich 12: sinf darajasi (1–11), oynadan chiqishda avto-yakunlash (2-chiqishda), `seed_sample_tests` (24 namunaviy test), pushti gulli OCH PUSHTI dizayn.

## Bosqich 13 (YAKUNLANGAN, commit qilingan)
- Backend: kasr ball (Decimal; JSON raqam), til darajasi A1-C1 (`Test.language/language_level`, `User.english_level/russian_level`), aralashtirish STANDART yoqilgan (har urinishga o'z tartibi), `seed_olympiad_tests` (33 test: matematika, ingliz va rus tili - har fanga 1-11 sinfning har biriga bittadan; til fanlarida daraja sinfga qarab: 1-2 A1, 3 A1+, 4 A2, 5 A2+, 6 B1, 7 B1+, 8 B2, 9 B2+, 10-11 C1; 30 savol, 10x0,9 + 10x1,5 + 10x2,6 = 50 ball, 60 daq, 1 urinish, to'liq ekran). Backend 639 test.
- Frontend: kasr ball ko'rinishi va kiritish (`utils/formatScore.js`), til darajasi test belgisi/filtri (o'quvchi darajani TANLAMAYDI — 2026-10-24 qaror: daraja ko'rinishni cheklamaydi, olimpiada testlari hammaga ko'rinadi), "Olimpiada" belgisi, och pushti PNG ikonlar. Frontend 1830 test (to'liq yurishda 1-2 ta tasodifiy timeout, alohida yurganda o'tadi).
- Dev bazaga 33 ta olimpiada testi (har fan 1-11 sinf; eski daraja bo'yicha ingliz/rus testlari va takror namunaviy ingliz/matematika testlari o'chirildi) yuklangan (faol). Jonli tekshiruv: darajasiz o'quvchi ko'rmaydi, B1 faqat B1 ni ko'radi, to'liq to'g'ri javobda 50/50, ikki o'quvchida savol tartibi turlicha, 2-urinish taqiqlangan.
- Odam tekshiruvi uchun hujjat: `OLIMPIADA_SAVOLLARI_TEKSHIRUV.docx` (har test, savol, variantlar, to'g'ri javob belgilangan).

## Bosqich 14 (qisman, commit qilingan)
- Sertifikat PDF (QR, daraja diplomi, kirill shrift DejaVu), /api/certificates/verify/<kod>/, /verify sahifasi, yuklab olish tugmasi.
- To'liq ekran HAR DOIM majburiy (o'qituvchi formasida tanlov yo'q); API qo'llab-quvvatlanmasa (iPhone Safari) o'tkaziladi, o'quvchi bloklanmaydi. Telefonda imtihon sahifasi tuzatildi.
- Avto-sinf guruhlari: o'quvchi grade_level bo'yicha "{N}-sinf" ga avtomatik qo'shiladi (`auto_grade`, signal, `sync_grade_classes`); hamma o'qituvchi o'qiydi (jadval/sertifikat ham), tahrirlash/o'chirish/a'zolar FAQAT admin (`can_edit`); yangi avto-guruh egasi birinchi faol admin (yo'q bo'lsa o'qituvchi); ro'yxatda "Avtomatik" belgisi.
- FOYDALANUVCHI QARORI (2026-10-30): fanlar va sinflarni (yaratish/tahrirlash/o'chirish, a'zolar, ommaviy import, parol tiklash) FAQAT admin boshqaradi; o'qituvchi HAMMA sinf va fanlarni faqat KO'RADI (403 yozsa), testni istalgan mavjud sinfga tayinlaydi, jamlama/sertifikatni ko'radi. Eski "teacher fan CRUD" (FR-SUBJ-2) bekor.
- 16c bajarildi: /privacy va /terms (uz/ru/en, footer + register havolasi), vaqt zonasi tekshirildi (Asia/Tashkent, mahalliy sana), kosmetik: Rost/Yolg'on yagona atama, Tab almashtirish, kichik ikonka tugmalar mobilda 44px.
- Ommaviy bosh sahifa /, /about, /guide (aloqa: VITE_CONTACT_* env).
- Windows avtomatik zaxira skriptlari: deploy/windows/*.ps1 (o'rnatish: install_backup_task.ps1, hali o'rnatilmagan).
- Backend 680 test, frontend ~1904 test.
- KEYINGI (rejada): qayta mashq, Xatolarim, umumiy reyting/medallar, ota-ona havolasi, Telegram, ko'p variantli savollar, SMS parol tiklash, imtihon jurnali, audio.

## Keyingi sessiya uchun
1. Olimpiada savollarini fan o'qituvchilari tekshirsin (hujjat tayyor); xato topilsa `backend/apps/tests_app/olympiad_data/*.py` ni tuzatib, testlarni qayta yaratish (mavjud testlarni o'chirib `seed_olympiad_tests` ni qayta yurgizish).
2. Real fullscreen, alt+tab, telefon, Firefox/Safari sinovi.
3. Prod: server, PostgreSQL, HTTPS (`deploy/README.md`), tashqi zaxira.
4. Ixtiyoriy yaxshilash: backend `total_points` maydoni va `?olympiad=` filtri.
## Ma'lum cheklovlar
- Real fullscreen / alt+tab / Firefox / Safari sinalmagan; PostgreSQL, Docker, nginx, Sentry real muhitda sinalmagan.
- Oynadan chiqish faqat shu qurilmadagi oyna/tab/fullscreenni aniqlaydi; telefon yoki AI vositalarini aniqlab bo'lmaydi.
- Ommaviy import 100 qator/so'rov (parol hashlash sekin; prodda server timeout 300 s).
- Namunaviy va olimpiada savollari agent tomonidan yozilgan: faqat tuzilma avtomatik tekshirilgan, faktlar odam tomonidan emas.

## Demo
Loyiha papkasidagi `DEMO_LOGINS.txt` (gitignored) — admin / oqituvchi / oquvchi1 / oquvchi2. Saytni ochish: backend `manage.py runserver 8000`, frontend `npm run dev` (5173).

## Zaxira
`git` remote yo'q (foydalanuvchida GitHub yo'q). Zaxira: `Desktop\BM_examer_ZALOHA.bundle` (`git bundle create ... --all`).

## Qisqa javob (short_answer) savol turi — TZ da yo'q: qo'shimcha tur, foydalanuvchi talabi
- O'quvchi variant tanlamaydi, javobni yozadi (<= 200 belgi). `Question.accepted_answers` (JSON, 1..10 ta), `Answer.text_answer`.
- Tekshirish: `backend/apps/results/short_answer.py` (bo'shliq/registr/oxiridagi nuqta, `1,5 = 1.5 = 3/2`, unicode minus, `≤`, `√`, `[-3; 5]`); to'liq ball yoki 0.
- accepted_answers o'quvchiga test jarayonida ochilmaydi; natija rejimi ruxsat bergach `questions[].text_answer/accepted_answers`.
- Mavjud turlar (single/multiple/true_false, "True/False/Not given") o'zgarmagan. Excel: `type=short_answer`, `correct` = javoblar ("|" bilan); Word: variantsiz "Javob: 25".


## Sessiya xulosasi (2026-10-30, /stop)
- Qilindi: avto-sinf guruhlari ("{N}-sinf"), to'liq ekran majburiy (iPhone Safari'da o'tkaziladi), maxfiylik/shartlar sahifalari, Word (.docx) dan savol import (avto-raqamlash ham), "Yaratish va fayldan yuklash" tugmasi, fanlar/sinflar faqat admin (o'qituvchi faqat ko'radi), qisqa javobli savol turi, test 104 ("28-imtihon 8-sinf 2-variant", Matematika, DRAFT; 21-30 qisqa javob).
- Yangi: results/short_answer.py, tests_app/word_import.py, migratsiyalar tests_app 0008-0009, results 0007, classes 0002.
- Keyingi sessiya: (1) 104-testdagi javoblarni o'qituvchi tekshirib faollashtiradi (3-savol D varianti o'zgartirilgan; 24-savol ifoda javobi matnga bog'liq); (2) Chrome'da haqiqiy to'liq ekran, fayl yuklash, telefon sinovi (qo'lda); (3) internetga chiqarish (tunnel/hosting) — foydalanuvchi qarori; (4) ru/en tarjimalar va huquqiy matnlar tashqi ko'rik; (5) git remote yo'q — push qilinmaydi, zaxira: zip/bundle.

## Formulali va javobsiz Word import + Javoblar kaliti (2026-11-04)
- `tests_app/omml.py`: Word tenglamasi (OMML `m:oMath`) -> LaTeX; abzatsdagi matn/formula/rasm TARTIB bilan (`$...$`). `word_import.py`: bir qatordagi "A) .. B) .. C) .. D) .." (tab bilan, formulali) bo'linadi; "1) 2)" kichik ro'yxat savol emas; "Foydalanish uchun formulalar" bo'limi tashlanadi; srcRect bo'yicha qirqilgan rasm savolga (`Question.image`).
- JAVOBSIZ REJIM (avtomatik, faylda hech bir savolda javob belgisi/kalit bo'lmasa): variantli savollar to'g'ri javobsiz, bo'sh "Javob:" yoki rasmli variantsiz savol -> `short_answer` (accepted_answers bo'sh). Xato: faqat variantsiz VA "Javob:" qatori yo'q VA rasmsiz savol. Bankka import — doim qat'iy. Majburlash/o'chirish: `answers_pending=1|0` (form maydoni).
- `needs_answer` (savol serializerida): variantli savolda to'g'ri variant yo'q yoki short_answer da accepted_answers bo'sh. Faqat DRAFT testda; faollashtirishda `400 questions_need_answers`.
- API: `GET /api/tests/{id}/answer-key/` (`?summary=1` yengil), `PUT|POST` `{answers:[{question_id, choice_ids}|{question_id, accepted_answers}]}` — atomik, faqat draft (409 test_not_draft), xato `400 answer_key_errors`. Import javobida `questions[]`, `needs_answers_count`, `with_images`.
- Frontend: `AnswerKeyModal.jsx` (titul: A-D doirachalari 44px, KaTeX matn 2 qatorga qirqilgan, klaviatura A-F/strelkalar), Savollar tabida banner + "Javoblar kaliti" tugmasi; import (Word, javobsiz) tugagach oyna avtomatik ochiladi.
- Ballar (olimpiada 50 ballik): javobsiz Word importda ball avtomatik savol tartib raqami bo'yicha 1-10 -> 1.2, 11-20 -> 1.8, 21+ -> 2.0 (30 savolda 50; faylda aniq `[ball]` ustun; javobli import/Excel/oddiy yaratish — 1 ball). answer-key PUT elementlarida ixtiyoriy `points` (0.1..100, <= 2 kasr, faqat `points` bo'lsa javob o'zgarmaydi), ommaviy `PUT|POST /api/tests/{id}/points/` `{items:[{question_id, points}]}` yoki `{ranges:[{from,to,points}]}` (atomik, faqat draft 409 test_not_draft, xato `answer_key_errors` | `invalid_points`). `AnswerKeyModal` har savolda ball maydoni + "Ball taqsimoti" paneli (1-10:1.2, 11-20:1.8, 21-oxirigacha:2, "Qo'llash", "Jami: N ball"); Saqlash javob + o'zgargan ballarni bitta so'rovda yuboradi.
