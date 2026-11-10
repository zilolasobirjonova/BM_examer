# 🎓 BM_examer — Ishlab Chiqish Rejasi (v2.0)

## Loyiha haqida
**BM_examer** — o'quvchilardan test olish platformasi. O'qituvchilar istalgan fanidan test tuza oladi, o'quvchilar esa testlarni belgilangan vaqt ichida yechadi.

**Texnologiyalar:** Django REST Framework (backend) + React JS (frontend) + SQLite (database)

---

## 📐 Arxitektura

```mermaid
graph TB
    subgraph Frontend["🖥️ Frontend - React JS + Vite"]
        A[React Router] --> B[Auth Pages]
        A --> C[Admin Dashboard]
        A --> D[Teacher Panel]
        A --> E[Student Panel]
    end
    
    subgraph Backend["⚙️ Backend - Django DRF"]
        F[REST API] --> G[Auth & JWT]
        F --> H[Users App]
        F --> I[Tests App]
        F --> J[Results App]
        F --> K[Subjects App]
    end
    
    subgraph DB["🗄️ Database"]
        L[SQLite]
    end
    
    subgraph Storage["📁 Media Storage"]
        M[Rasmlar / Media fayllar]
    end
    
    Frontend -->|HTTP/JSON| Backend
    Backend --> DB
    Backend --> Storage
```

---

## 👥 Foydalanuvchi rollari

| Rol | Imkoniyatlar |
|-----|-------------|
| **Admin** | Barcha foydalanuvchilarni boshqarish, tahrirlash, o'chirish. Barcha testlar va natijalarni ko'rish. Tizim statistikasi. Fanlar boshqaruvi. |
| **Teacher** | Test yaratish/tahrirlash/o'chirish. Savol banki bilan ishlash. Natijalar va statistikani ko'rish. Natijalarni export qilish (PDF/Excel/Word). O'z profilini tahrirlash. |
| **Student** | Testlarni yechish (ro'yxatdan yoki test kodi orqali). O'z natijalarini ko'rish. Progress va tarixni ko'rish. O'z profilini tahrirlash. |

---

## 🎯 Asosiy xususiyatlar

### Savol turlari
| Tur | Tavsif |
|-----|--------|
| **Bitta to'g'ri javob** (Single Choice) | Variantlardan faqat bittasi to'g'ri |
| **Ko'p to'g'ri javob** (Multiple Choice) | Bir nechta variant to'g'ri bo'lishi mumkin |
| **True/False** | Ha yoki Yo'q (Rost yoki Yolg'on) |

### Test kodi tizimi
- Teacher test yaratganda **unikal test kodi** avtomatik generatsiya bo'ladi (masalan: `BM-A1B2C3`)
- Student test kodini kiritib testga kira oladi
- Student shuningdek, mavjud testlar ro'yxatidan ham tanlashi mumkin

### Qayta urinish limiti
- Teacher har bir test uchun **qayta urinishlar sonini** belgilaydi (1, 2, 3, ... yoki cheksiz `0`)
- Tizim student necha marta test yechganini kuzatib boradi

### Test holatlari
```mermaid
stateDiagram-v2
    [*] --> Draft : Test yaratildi
    Draft --> Active : Teacher aktivlashtirdi
    Active --> Completed : Teacher yakunladi
    Completed --> [*]
```
- **Draft** — Test hali tayyorlanmoqda, studentlarga ko'rinmaydi
- **Active** — Test faol, studentlar yecha oladi
- **Completed** — Test yakunlangan, faqat natijalar ko'rinadi

### Natija ko'rsatish sozlamasi
Teacher har bir test uchun tanlaydi:
- Faqat ball va foizni ko'rsatish
- To'g'ri javoblarni ham ko'rsatish
- Har bir savolning batafsil tahlilini ko'rsatish

### Savollar va variantlar aralashishi
- Teacher sozlaydi: savollar tartibi aralashtiriladimi
- Variantlar tartibi ham aralashtiriladimi
- Anti-cheating uchun muhim

### Savolga media qo'shish
- Savol matniga **rasm** biriktirish imkoniyati
- Savol matnida **matematik formulalar** yozish imkoniyati (MathJax/KaTeX)

### Savollarni import/export
- Savollarni **Excel** formatda yuklash va yuklab olish
- Savollarni **Word** formatda yuklab olish
- Natijalarni **PDF** formatda yuklab olish

### Anti-cheating
- Tab almashtirish (tab switch) aniqlash va hisoblash
- Fullscreen mode (MAJBURIY: har doim talab qilinadi; API qo'llab-quvvatlanmasa, masalan iPhone Safari, o'tkaziladi)

---

## 🗃️ Ma'lumotlar bazasi modellari

```mermaid
erDiagram
    User ||--o{ Test : creates
    User ||--o{ TestAttempt : takes
    Test ||--|{ Question : contains
    Question ||--|{ Choice : has
    Test ||--o{ TestAttempt : "attempted by"
    TestAttempt ||--|{ Answer : contains
    Answer }o--|| Question : "answers"
    Answer }o--o{ Choice : "selects"
    Subject ||--o{ Test : categorizes
    QuestionBank ||--o{ Question : stores

    User {
        int id PK
        string username
        string email
        string first_name
        string last_name
        string role "admin/teacher/student"
        string avatar
        string phone
        datetime created_at
    }

    Subject {
        int id PK
        string name
        string description
        string icon
        datetime created_at
    }

    QuestionBank {
        int id PK
        string name
        int subject_id FK
        int created_by FK
        datetime created_at
    }

    Test {
        int id PK
        string title
        string description
        int subject_id FK
        int created_by FK
        string test_code "unique auto-generated"
        int duration_minutes
        string difficulty "easy/medium/hard"
        string status "draft/active/completed"
        boolean shuffle_questions
        boolean shuffle_choices
        int max_attempts "0=cheksiz"
        string show_results "score_only/correct_answers/detailed"
        datetime created_at
        datetime updated_at
    }

    Question {
        int id PK
        int test_id FK "nullable"
        int bank_id FK "nullable"
        string question_type "single/multiple/true_false"
        text text
        string image "nullable"
        boolean has_formula
        string difficulty "easy/medium/hard"
        int points "ball"
        int order
    }

    Choice {
        int id PK
        int question_id FK
        string text
        boolean is_correct
        int order
    }

    TestAttempt {
        int id PK
        int test_id FK
        int student_id FK
        int attempt_number
        datetime started_at
        datetime finished_at
        float score
        int total_questions
        int correct_answers
        float percentage
        boolean is_completed
        int tab_switches
    }

    Answer {
        int id PK
        int attempt_id FK
        int question_id FK
        boolean is_correct
        float points_earned
    }

    AnswerChoice {
        int id PK
        int answer_id FK
        int choice_id FK
    }
```

> [!NOTE]
> `Answer` va `Choice` orasida ko'p-ko'p (many-to-many) aloqa `AnswerChoice` orqali — bu **ko'p to'g'ri javobli** savollar uchun kerak.

---

## 🔧 API Endpoints

### Auth
| Method | Endpoint | Tavsif |
|--------|----------|--------|
| POST | `/api/auth/register/` | Ro'yxatdan o'tish |
| POST | `/api/auth/login/` | Tizimga kirish (JWT) |
| POST | `/api/auth/refresh/` | Token yangilash |
| GET | `/api/auth/profile/` | Profil ma'lumotlari |
| PUT | `/api/auth/profile/` | Profilni tahrirlash |
| POST | `/api/auth/change-password/` | Parolni o'zgartirish |

### Users (Admin)
| Method | Endpoint | Tavsif |
|--------|----------|--------|
| GET | `/api/users/` | Barcha foydalanuvchilar (filter, search, pagination) |
| GET | `/api/users/{id}/` | Bitta foydalanuvchi |
| PUT | `/api/users/{id}/` | Tahrirlash |
| DELETE | `/api/users/{id}/` | O'chirish |
| GET | `/api/users/stats/` | Foydalanuvchilar statistikasi |

### Subjects
| Method | Endpoint | Tavsif |
|--------|----------|--------|
| GET | `/api/subjects/` | Fanlar ro'yxati |
| POST | `/api/subjects/` | Fan qo'shish (admin/teacher) |
| PUT | `/api/subjects/{id}/` | Fan tahrirlash |
| DELETE | `/api/subjects/{id}/` | Fan o'chirish |

### Tests
| Method | Endpoint | Tavsif |
|--------|----------|--------|
| GET | `/api/tests/` | Testlar ro'yxati (filter by status, subject) |
| POST | `/api/tests/` | Test yaratish (teacher) |
| GET | `/api/tests/{id}/` | Test batafsil |
| PUT | `/api/tests/{id}/` | Test tahrirlash |
| DELETE | `/api/tests/{id}/` | Test o'chirish |
| POST | `/api/tests/{id}/activate/` | Testni aktivlashtirish |
| POST | `/api/tests/{id}/complete/` | Testni yakunlash |
| GET | `/api/tests/by-code/{code}/` | Test kodidan test topish |
| POST | `/api/tests/{id}/start/` | Testni boshlash (student) |
| POST | `/api/tests/{id}/submit/` | Testni yakunlash (student) |
| POST | `/api/tests/{id}/save-answer/` | Javobni saqlash (auto-save) |

### Questions
| Method | Endpoint | Tavsif |
|--------|----------|--------|
| GET | `/api/tests/{id}/questions/` | Savollar ro'yxati |
| POST | `/api/tests/{id}/questions/` | Savol qo'shish |
| PUT | `/api/questions/{id}/` | Savolni tahrirlash |
| DELETE | `/api/questions/{id}/` | Savolni o'chirish |
| POST | `/api/questions/import/` | Savollarni Excel'dan import qilish |
| GET | `/api/questions/export/{test_id}/` | Savollarni Excel/Word'da export qilish |

### Question Bank
| Method | Endpoint | Tavsif |
|--------|----------|--------|
| GET | `/api/question-banks/` | Savol banklari |
| POST | `/api/question-banks/` | Yangi bank yaratish |
| GET | `/api/question-banks/{id}/questions/` | Bank savollarini ko'rish |
| POST | `/api/question-banks/{id}/add-to-test/` | Bankdan testga savol qo'shish |

### Results
| Method | Endpoint | Tavsif |
|--------|----------|--------|
| GET | `/api/results/my/` | O'z natijalarim (student) |
| GET | `/api/results/test/{id}/` | Test natijalari va reyting (teacher) |
| GET | `/api/results/test/{id}/export/` | Natijalarni export (PDF/Excel) |
| GET | `/api/results/attempt/{id}/` | Bitta urinish batafsil |
| GET | `/api/results/stats/` | Umumiy statistika (teacher/admin) |
| GET | `/api/results/leaderboard/{test_id}/` | Test reytingi |

---

## 📁 Loyiha tuzilmasi

```
BM_Exam_project/
├── backend/
│   ├── config/                 # Django project settings
│   │   ├── __init__.py
│   │   ├── settings.py
│   │   ├── urls.py
│   │   └── wsgi.py
│   ├── apps/
│   │   ├── accounts/           # User model, auth, profiles
│   │   │   ├── models.py
│   │   │   ├── serializers.py
│   │   │   ├── views.py
│   │   │   ├── urls.py
│   │   │   ├── permissions.py
│   │   │   └── signals.py
│   │   ├── subjects/           # Fan/kategoriya
│   │   │   ├── models.py
│   │   │   ├── serializers.py
│   │   │   ├── views.py
│   │   │   └── urls.py
│   │   ├── tests_app/          # Test, Question, Choice
│   │   │   ├── models.py
│   │   │   ├── serializers.py
│   │   │   ├── views.py
│   │   │   ├── urls.py
│   │   │   ├── utils.py        # Test code generator, Excel import/export
│   │   │   └── signals.py
│   │   ├── question_bank/      # Savol banki
│   │   │   ├── models.py
│   │   │   ├── serializers.py
│   │   │   ├── views.py
│   │   │   └── urls.py
│   │   └── results/            # TestAttempt, Answer, Stats
│   │       ├── models.py
│   │       ├── serializers.py
│   │       ├── views.py
│   │       ├── urls.py
│   │       └── export.py       # PDF/Excel/Word export
│   ├── media/                  # Yuklangan rasmlar
│   ├── manage.py
│   └── requirements.txt
│
└── frontend/
    ├── public/
    ├── src/
    │   ├── api/                # Axios instance, API calls
    │   ├── components/         # Reusable components
    │   │   ├── common/         # Button, Input, Modal, Timer, MathRenderer
    │   │   ├── layout/         # Navbar, Sidebar, Footer
    │   │   └── charts/         # Statistika grafiklari
    │   ├── pages/
    │   │   ├── auth/           # Login, Register
    │   │   ├── admin/          # Admin dashboard
    │   │   ├── teacher/        # Teacher panel
    │   │   └── student/        # Student panel
    │   ├── context/            # Auth context, Theme context
    │   ├── hooks/              # Custom hooks
    │   ├── utils/              # Helper functions
    │   ├── App.jsx
    │   └── main.jsx
    ├── package.json
    └── vite.config.js
```

---

## 📅 Ishlab chiqish bosqichlari

### 📌 Bosqich 1: Backend asosi (Backend Foundation)
> Django loyihasini yaratish, modellar, autentifikatsiya

- [x] Django loyihasini sozlash (`config/`)
- [x] Custom User modeli (role, avatar, phone)
- [x] JWT autentifikatsiya (djangorestframework-simplejwt)
- [x] Subject modeli
- [x] Test modeli (test_code, status, max_attempts, shuffle, show_results)
- [x] Question modeli (question_type, image, has_formula, points)
- [x] Choice modeli
- [x] QuestionBank modeli
- [x] TestAttempt modeli (attempt_number, percentage, tab_switches)
- [x] Answer va AnswerChoice modellari
- [x] Admin panel sozlash
- [x] Test code generator utility

### 📌 Bosqich 2: Backend API (API Development)
> Barcha CRUD endpointlar va permission'lar

- [x] Auth API (register, login, profile, change-password)
- [x] Users API (admin CRUD, stats, filter, search)
- [x] Subjects API (CRUD)
- [x] Tests API (CRUD + activate/complete + start/submit + save-answer + by-code)
- [x] Questions API (CRUD + import/export)
- [x] Question Bank API
- [x] Results API (natijalar, reyting, leaderboard, statistika)
- [x] Permission classlar (IsAdmin, IsTeacher, IsStudent, IsOwner)
- [x] Export utilities (PDF, Excel, Word)
- [x] Pagination, filtering, searching
- [x] API testlari

### 📌 Bosqich 3: Frontend asosi (Frontend Foundation)
> React loyihasini yaratish, routing, auth

- [x] Vite + React loyihasini yaratish
- [x] Routing sozlash (React Router)
- [x] Auth context va protected routes
- [x] Login/Register sahifalari
- [x] Axios instance va interceptorlar (JWT refresh)
- [x] Umumiy komponentlar (Button, Input, Modal, Loader, Timer)
- [x] MathJax/KaTeX komponent (formulalar uchun)
- [x] Layout komponentlari (Navbar, Sidebar)
- [x] Dark/Light mode (Theme context)

### 📌 Bosqich 4: Admin panel (Admin Dashboard)
> Admin funktsionalligi

- [x] Admin dashboard (statistika: foydalanuvchilar, testlar, natijalar)
- [x] Foydalanuvchilar ro'yxati va boshqaruvi (filter, search, pagination)
- [x] Fanlar boshqaruvi (CRUD)
- [x] Testlar monitoringi (barcha testlar, statuslar)
- [x] Tizim statistikasi grafiklari

### 📌 Bosqich 5: Teacher panel (Teacher Features)
> O'qituvchi funktsionalligi

- [x] Teacher dashboard (o'z testlari, statistika)
- [x] Test yaratish formasi (barcha sozlamalar bilan)
- [x] Savol qo'shish (tur tanlash: single/multiple/true_false)
- [x] Savolga rasm yuklash
- [x] Savol matniga formula kiritish
- [x] Test tahrirlash va status o'zgartirish
- [x] Savol banki boshqaruvi
- [x] Savollarni Excel'dan import qilish
- [x] Savollarni Excel/Word'da export qilish
- [x] Natijalar sahifasi (reyting, statistika)
- [x] Natijalarni PDF/Excel'da export qilish
- [x] Test kodi ko'rsatish va nusxalash

### 📌 Bosqich 6: Student panel (Student Features)
> O'quvchi funktsionalligi

- [x] Student dashboard (mavjud testlar, so'nggi natijalar)
- [x] Mavjud testlar ro'yxati (filter by subject)
- [x] Test kodini kiritib testga kirish
- [x] Test yechish sahifasi:
  - [x] Timer (ortga hisob)
  - [x] Savol navigatsiyasi (savol raqamlari)
  - [x] Javob tanlash (radio/checkbox/true-false)
  - [x] Formulalarni ko'rsatish (MathJax/KaTeX)
  - [x] Rasmlarni ko'rsatish
  - [x] Ortga qaytish va javob o'zgartirish
  - [x] Belgilanmagan savollar indikatori
  - [x] Auto-save (har bir javob avtomatik saqlanadi)
  - [x] Tab switch detection va hisoblash
- [x] Test yakunlash va natija ko'rish
- [x] Reyting/Leaderboard ko'rish
- [x] O'z natijalari tarixi

### 📌 Bosqich 7: Qo'shimcha funksiyalar (Polish & Extra Features)
> Yaxshilashlar va optimizatsiya

- [x] Responsive dizayn (mobil qurilmalar)
- [x] Statistika grafiklari (Chart.js / Recharts)
- [x] Loading skeletonlar va animatsiyalar
- [x] Error handling va xabarlar (toast/notification)
- [x] SEO va performance optimizatsiya
- [x] Fullscreen mode (test paytida)
- [~] Bildirishnomalar (test tayinlanganda) — qisman: o'qituvchi so'rovi va test yakunlanishi bildirishnomalari bor; "tayinlash" 8-bosqichda

---

# 🚀 Keyingi bosqichlar (v3.0) — sayt sifatini oshirish

> Bosqich 1–7 bajarilgan va tekshirilgan. Quyidagilar haqiqiy maktab/sinf foydalanishi uchun kerakli yaxshilashlar
> (foydalanuvchi bilan kelishilgan qarorlar: parol tiklash — **vaqtinchalik parol** bilan (email/SMTP yo'q);
> email tasdiqlash — **hozircha yo'q**; standart mavzu — **Avto** (tizim sozlamasi)).

### 📌 Bosqich 8: Sinflar (guruhlar) va testni tayinlash
> O'qituvchi sinf yaratadi, o'quvchilarni qo'shadi, testni butun dunyoga (kod bilan) yoki faqat tanlangan sinflarga ochadi.

- [x] Backend: `SchoolClass` (nom, egasi=o'qituvchi, a'zolar), a'zolik API (qo'shish/olib tashlash, ommaviy), admin hammasini ko'radi
- [x] Testga `assigned_classes`: tayinlanmagan test — oldingidek kod bilan hammaga; tayinlangan test — faqat shu sinflar o'quvchilariga (by-code/start/ro'yxat)
- [x] Bildirishnoma `test_assigned` (test faollashganda yoki sinf keyin qo'shilganda)
- [x] Natijalarni sinf bo'yicha filtrlash va sinf o'rtachasi (o'qituvchi natijalar va statistika)
- [x] Frontend: o'qituvchi "Sinflar" sahifalari, test formasida "Kimlar yecha oladi", natijalarda sinf filtri; o'quvchida "Mening sinflarim" va sinf testi belgisi

### 📌 Bosqich 9: Foydalanuvchilarni boshqarish: parol tiklash va ommaviy qo'shish
- [x] Parolni tiklash: admin (va o'z sinfi o'quvchisi uchun o'qituvchi) bir martalik **vaqtinchalik parol** beradi; foydalanuvchi birinchi kirishda yangi parol qo'yishga majbur (`must_change_password`, server tomonida ham majburlanadi)
- [x] O'quvchilarni Excel/CSV dan ommaviy yaratish (F.I.Sh. -> login + vaqtinchalik parol avtomatik, ixtiyoriy sinfga qo'shish), natijani bir martalik yuklab olinadigan fayl (login/parollar) sifatida berish
- [x] Frontend: admin/o'qituvchi uchun "Parolni tiklash" va "O'quvchilarni import qilish"; majburiy parol almashtirish sahifasi

### 📌 Bosqich 10: Imtihon himoyasi, tahlil va o'qituvchi qulayliklari
- [x] Bitta urinish — bitta qurilma: boshqa qurilmadan davom ettirilsa eskisi bloklanadi (aniq xabar bilan)
- [x] Natijalar tahlili: eng qiyin savollar (xato foizi), savollar bo'yicha statistika, sinflarni taqqoslash
- [x] Savollar tartibini o'zgartirish (yuqoriga/pastga), savolni va testni nusxalash
- [x] Yangi o'qituvchi uchun qadamma-qadam ko'rsatma (onboarding checklist)
- [x] Vaqt tugashiga yaqin ovozli ogohlantirish (ixtiyoriy, o'chirib qo'yiladi)

### 📌 Bosqich 11: Ishonchlilik, deploy tayyorligi va ko'rinish
- [x] PostgreSQL qo'llab-quvvatlash (`DATABASE_URL` muhit o'zgaruvchisi; SQLite default qoladi), docker-compose/nginx namunalari
- [x] Zaxira nusxa: `manage.py backup_db` (SQLite va PostgreSQL), cron hujjati; yetim (orphan) fayllarni tozalash buyrug'i
- [x] Xatolarni kuzatish: ixtiyoriy Sentry integratsiyasi (faqat DSN berilsa ishlaydi)
- [x] Mavzu: **Avto** (tizim sozlamasi) + Yorug'/Qorong'i uch holatli almashtirgich
- [x] Brend: logotip va sayt nomini oson almashtirish (`VITE_APP_NAME`, `public/logo.svg`), README'da ko'rsatma
- [x] Kichik qoldiqlar: bildirishnoma ro'yxatida `unread_count`, eksportda savol rasmlari
- [x] Hujjat: GitHub'ga yuklash qo'llanmasi (agar kerak bo'lsa), ildiz README va backend/frontend hujjatlarini yangilash

> **Tartib:** 8 -> 9 -> 10 -> 11. Har bosqich: backend -> frontend -> mustaqil tekshiruv (testlar, jonli HTTP, brauzer, a11y) -> commit.

---

## 🎨 UI/UX dizayn konseptsiyasi

- **Ranglar:** Ko'k-binafsha gradient asosiy rang, quyuq fon (dark mode default)
- **Shrift:** Inter yoki Outfit (Google Fonts)
- **Stil:** Glassmorphism elementlari, yumshoq soyalar, zamonaviy kartochkalar
- **Animatsiyalar:** Sahifa o'tishlari, hover effektlar, timer animatsiyasi, progress barlar
- **Responsive:** Barcha qurilmalarda ishlaydi
- **Formulalar:** KaTeX yoki MathJax orqali matematik formulalar

---

## 🛠️ Texnologiyalar to'plami

### Backend
| Texnologiya | Maqsad |
|-------------|--------|
| Python 3.11+ | Dasturlash tili |
| Django 5.x | Web framework |
| Django REST Framework | API |
| djangorestframework-simplejwt | JWT autentifikatsiya |
| Pillow | Rasm ishlov berish |
| openpyxl | Excel import/export |
| python-docx | Word export |
| ReportLab / WeasyPrint | PDF export |
| django-filter | Filterlash |
| django-cors-headers | CORS sozlash |

### Frontend
| Texnologiya | Maqsad |
|-------------|--------|
| React 18+ | UI framework |
| Vite | Build tool |
| React Router v6 | Routing |
| Axios | HTTP so'rovlar |
| KaTeX / react-katex | Matematik formulalar |
| Recharts / Chart.js | Grafiklar |
| React Icons | Ikonkalar |
| React Hot Toast | Bildirishnomalar |

---

> [!IMPORTANT]
> Har bir bosqich tugagandan so'ng test qilinadi va keyingi bosqichga o'tiladi.
> Birinchi bosqichdan boshlaymiz — **Backend asosi**.

> [!TIP]
> Har bir bosqichda commit qilish tavsiya etiladi. Git bilan ishlash rejasi:
> - `main` — barqaror versiya
> - `develop` — ishlab chiqish
> - `feature/*` — yangi xususiyatlar

### 📌 Bosqich 12: Sinf darajasi (1-11), imtihon himoyasini kuchaytirish, namunaviy testlar
- [x] Backend: `User.grade_level` (1-11, ixtiyoriy; o'quvchi o'zi tanlaydi: ro'yxatdan o'tish + profil; ommaviy importda ixtiyoriy `grade` ustuni), `Test.grade_levels` (bir yoki bir nechta daraja, bo'sh = darajaga cheklanmaydi); o'quvchi ko'rinish qoidasi darajani ham hisobga oladi (ro'yxat, kod bilan kirish, start); mavjud sinflar (9-A) mexanizmi saqlanadi
- [x] Backend: imtihon oynasidan chiqish (blur/tab/fullscreen chiqish) — 1-chiqishda ogohlantirish, 2-chiqishda server tomonida avtomatik yakunlash (javoblar saqlanadi, natija hisoblanadi, `auto_submitted` belgisi, o'qituvchi natijasida sabab ko'rinadi)
- [x] Backend: `manage.py seed_sample_tests` — turli fan va darajalar uchun ko'p namunaviy testlar (idempotent)
- [x] Frontend: profil/ro'yxatdan o'tishda daraja tanlash; test formasida daraja tanlash; o'quvchi ro'yxatida daraja belgisi/filtr; imtihonda chiqish ogohlantirishi va avto-yakunlash oynasi; natijada "avto-yakunlandi" belgisi

### 📌 Bosqich 13: Olimpiada testlari, kasr ball, til darajasi (A1-C1), aralashtirish
- [x] Backend: ball kasr son (0.9 / 1.5 / 2.6), Decimal hisob, JSON raqam; aralashtirish standart YOQILGAN (har urinishga o'z tartibi)
- [x] Backend: til darajasi (Test.language/language_level, User.english_level/russian_level) va ko'rinish qoidasi; `seed_olympiad_tests`
- [x] Ma'lumot: Matematika 1-11 sinf (11 x 30), Ingliz tili 1-11 sinf (11 test, daraja sinfga qarab: 1-2 A1, 3 A1+, 4 A2, 5 A2+, 6 B1, 7 B1+, 8 B2, 9 B2+, 10-11 C1), Rus tili xuddi shunday (11 test); savol to'plami 9 daraja x 30; har test 30 savol: 10 x 0,9 + 10 x 1,5 + 10 x 2,6 = 50 ball
- [x] Frontend: kasr ball ko'rinishi va kiritish; profil/banner/test formasida til darajasi; olimpiada belgisi; PNG ikonlar och pushti
- [x] Yakuniy regressiya, hujjatlar, zaxira, savollar tekshiruv ro'yxati

### 📌 Bosqich 14: Ishonchlilik va jozibadorlik (maslahatlar asosida)
- [x] Sertifikat: tugallangan urinish uchun PDF (ism, test, ball, daraja diplomi, sana, QR + tekshiruv kodi), ommaviy tekshiruv sahifasi `/verify/<kod>`; o'quvchi natija sahifasidan yuklab oladi
- [x] Telefonda (375 px) imtihon sahifasi: audit va tuzatishlar (savol/variantlar o'qilishi, tugmalar, navigatsiya, fullscreen talabi)
- [x] Ommaviy bosh sahifa va "Biz haqimizda / yo'riqnoma / aloqa" (kirmagan foydalanuvchi uchun)
- [x] Avtomatik zaxira: Windows Task Scheduler skripti + tashqi papkaga nusxa, tiklashni tekshirish
- [ ] KEYINGI (hali boshlanmagan): qayta mashq rejimi, "Xatolarim" bo'limi, umumiy reyting va medallar, ota-ona uchun faqat-o'qish havolasi, Telegram bildirishnomalari, har sinf/daraja uchun ko'p variantli olimpiada savollari, SMS bilan parol tiklash, imtihon jurnali, audio savollar

### 📌 Bosqich 15: Xalqaro dizayn — rang sxemalari
- [x] Rang sxemasi tanlovi (Navbar + Profil + kirish sahifalari): "Ko'k-oltin" (STANDART, xalqaro neytral), "Zumrad", "Pushti gul"; tokenlar orqali; tanlov saqlanadi; Avto/Yorug'/Qorong'i bilan birga ishlaydi
- [x] Gulli bezaklar faqat "Pushti gul" sxemasida; standart sxemada geometrik/neytral bezak; logotip va theme-color sxemaga moslashadi; PNG ikonlar standart sxemada
- [x] Kontrast (WCAG AA) hamma sxemada, ikkala temada; axe 0

### 📌 Bosqich 16: Xalqaro tayyorlik — ko'p tillilik va huquqiy sahifalar
- [x] i18n infratuzilmasi (yengil, tashqi kutubxonasiz): tillar uz (lotin, standart), ru, en; til tanlagich; tanlov saqlanadi; `<html lang>`; sana/son formatlari tilga mos
- [x] Matnlarni til fayllariga ko'chirish: umumiy/kirish/o'quvchi (16a), o'qituvchi/admin (16b); backend xato kodlari uchun tarjima (CODE_HINTS)
- [x] Maxfiylik siyosati va Foydalanish shartlari sahifalari (/privacy, /terms; footer + ro'yxatdan o'tish havolasi; uz/ru/en) (NAMUNAVIY matn; yurist ko'rib chiqishi shart), cookie/saqlash haqida qisqa izoh
- [x] Vaqt zonasi: sanalar foydalanuvchi mahalliy vaqtida ko'rsatiladi (tekshirildi: frontend Intl mahalliy zona, backend USE_TZ + Asia/Tashkent; fayl nomlaridagi sana mahalliy kunga tuzatildi)
- [x] Avto-sinf guruhlari: o'quvchi sinf darajasi bo'yicha "{N}-sinf" guruhiga avtomatik qo'shiladi (`SchoolClass.auto_grade`); hamma o'qituvchi o'qiydi, tahrirlash/o'chirish/a'zolar faqat admin (`can_edit`)

### 📌 Bosqich 17: Texnik topshiriq (9G05CH.docx) bilan moslash
Topshiriq bandlari tekshirildi: rollar, autentifikatsiya, fanlar, testlar (holat oqimi, kod, max_attempts, natija rejimlari, aralashtirish), savollar (3 tur, rasm, KaTeX, Excel import, Excel/Word eksport), savol banki, test yechish (timer, auto-save, tab_switches, fullscreen ixtiyoriy), natijalar (PDF/Excel eksport, reyting), admin paneli, responsive - HAMMASI MAVJUD (Bosqich 1-14).
- [x] Sinf jamlama jadvali va 1-o'rin sertifikati (qo'shimcha, topshiriqdan tashqari)
- [x] **FR-SUBJ-2 izohi:** TZ dagi "teacher fan qo'shish/tahrirlash/o'chirish" foydalanuvchi qarori (2026-10-30) bilan O'ZGARTIRILDI: fanlar yozuvi FAQAT admin, teacher faqat o'qiydi. Xuddi shunday sinflar (yaratish/tahrirlash/o'chirish/a'zolar/ommaviy import/parol tiklash) faqat admin; teacher hamma sinflarni ko'radi, testni istalgan mavjud sinfga tayinlaydi, jamlama va sertifikatni ko'radi/yuklaydi
- [x] NFR-2: default tema QORONG'I (Avto/Yorug' tanlanishi saqlanadi)
- [x] NFR-3: interfeys tili default har doim O'ZBEK (ru/en faqat qo'lda tanlansa)
- Eslatma: topshiriqda React Router v6; loyihada v7 (v6 bilan mos API, shu talab bajarilgan)

## Qisqa javob (short_answer) — TZ da yo'q: qo'shimcha tur, foydalanuvchi talabi
Savol turi `short_answer`: o'quvchi javobni o'zi yozadi (son/qisqa matn), tizim `apps/results/short_answer.py` orqali avtomatik tekshiradi
(to'liq ball yoki 0). API: `POST /tests/{id}/save-answer/` `{question_id, text_answer}`; start/resume `saved_text_answers`;
savolda `accepted_answers` (faqat o'qituvchi/admin va natija rejimi ruxsat bergandan keyin). Excel `type=short_answer` + `correct` ("|" bilan
ajratilgan javoblar); Word: variantsiz "Javob: 25". Frontend: `components/exam/TextAnswer.jsx`, `components/results/ShortAnswer.jsx`.

## Formulali va javobsiz Word import + Javoblar kaliti (2026-11-04)
- `tests_app/omml.py`: Word tenglamasi (OMML `m:oMath`) -> LaTeX; abzatsdagi matn/formula/rasm TARTIB bilan (`$...$`). `word_import.py`: bir qatordagi "A) .. B) .. C) .. D) .." (tab bilan, formulali) bo'linadi; "1) 2)" kichik ro'yxat savol emas; "Foydalanish uchun formulalar" bo'limi tashlanadi; srcRect bo'yicha qirqilgan rasm savolga (`Question.image`).
- JAVOBSIZ REJIM (avtomatik, faylda hech bir savolda javob belgisi/kalit bo'lmasa): variantli savollar to'g'ri javobsiz, bo'sh "Javob:" yoki rasmli variantsiz savol -> `short_answer` (accepted_answers bo'sh). Xato: faqat variantsiz VA "Javob:" qatori yo'q VA rasmsiz savol. Bankka import — doim qat'iy. Majburlash/o'chirish: `answers_pending=1|0` (form maydoni).
- `needs_answer` (savol serializerida): variantli savolda to'g'ri variant yo'q yoki short_answer da accepted_answers bo'sh. Faqat DRAFT testda; faollashtirishda `400 questions_need_answers`.
- API: `GET /api/tests/{id}/answer-key/` (`?summary=1` yengil), `PUT|POST` `{answers:[{question_id, choice_ids}|{question_id, accepted_answers}]}` — atomik, faqat draft (409 test_not_draft), xato `400 answer_key_errors`. Import javobida `questions[]`, `needs_answers_count`, `with_images`.
- Frontend: `AnswerKeyModal.jsx` (titul: A-D doirachalari 44px, KaTeX matn 2 qatorga qirqilgan, klaviatura A-F/strelkalar), Savollar tabida banner + "Javoblar kaliti" tugmasi; import (Word, javobsiz) tugagach oyna avtomatik ochiladi.
- Ballar (olimpiada 50 ballik): javobsiz Word importda ball avtomatik savol tartib raqami bo'yicha 1-10 -> 1.2, 11-20 -> 1.8, 21+ -> 2.0 (30 savolda 50; faylda aniq `[ball]` ustun; javobli import/Excel/oddiy yaratish — 1 ball). answer-key PUT elementlarida ixtiyoriy `points` (0.1..100, <= 2 kasr, faqat `points` bo'lsa javob o'zgarmaydi), ommaviy `PUT|POST /api/tests/{id}/points/` `{items:[{question_id, points}]}` yoki `{ranges:[{from,to,points}]}` (atomik, faqat draft 409 test_not_draft, xato `answer_key_errors` | `invalid_points`). `AnswerKeyModal` har savolda ball maydoni + "Ball taqsimoti" paneli (1-10:1.2, 11-20:1.8, 21-oxirigacha:2, "Qo'llash", "Jami: N ball"); Saqlash javob + o'zgargan ballarni bitta so'rovda yuboradi.
