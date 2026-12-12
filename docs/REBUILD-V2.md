# InMotion V2 — saqlash inventari va qayta qurish hisoboti

Sana: 2026-10-29 · Tarmoq: `master` · Zaxira: `backup/pre-v2-rebuild-20261029`

> Mavzu: **Pink + Purple** (`#EC4899`). Avvalgi emerald-dark variant
> butunlay almashtirildi — `app/globals.css` dagi tokenlar yagona manba.

## 1. Zaxira (PHASE 0)

Hech narsa o'chirilmadi. Buzuvchi amallardan oldin:

| Nima | Qayerda |
|------|---------|
| Git branch | `backup/pre-v2-rebuild-20261029` (1344b13 commitida) |
| To'liq repo bundle | `../InMotion-backup-20261029/inmotion-repo.bundle` |
| Frontend snapshot | `../InMotion-backup-20261029/frontend-snapshot.tar.gz` |
| Backend snapshot | `../InMotion-backup-20261029/backend-snapshot.tar.gz` |

Tiklash: `git bundle` dan `git clone inmotion-repo.bundle` yoki
`git checkout backup/pre-v2-rebuild-20261029`.

Bajarilmagan amallar: `rm -rf`, `git reset --hard`, `git clean -fd`,
`git push --force`, DB drop, migratsiya o'chirish.

`.env` hech qachon commit qilinmadi — root `.gitignore` qo'shildi.

## 2. O'zgarmagan (PRESERVED)

- `.git/` va butun tarix
- Imtihon dvigateli: `backend/app/api/v1/endpoints/attempts.py`
- Ball hisoblash: `backend/app/services/scoring.py` (bir harf ham o'zgarmadi)
- AI import pipeline: `backend/app/services/ai_import/*`, `admin_imports.py`
- Auth va refresh-token oqimi: `auth.py`, `sessions.py`, `security.py`
- Telegram bot: `backend/bot/*`
- Mavjud migratsiyalar (5 ta) — biri ham tahrirlanmadi
- Savollar banki va test ma'lumotlari
- Imtihon ekrani: `frontend/app/exam/[attemptId]/`, `components/exam/*`
  (oq fon ataylab saqlandi — haqiqiy digital SAT ilovasiga o'xshashlik)
- Grafik kalkulyator: `frontend/lib/graphing/*`

## 3. Refaktor qilingan (mantiq saqlangan, ko'rinish yangilangan)

- `frontend/app/result/[attemptId]/page.tsx` — faqat CSS klasslari
- `frontend/app/admin/**` — Emerald Dark mavzusi, mantiq o'zgarmadi
- `backend/app/api/v1/endpoints/admin.py` — test metadata maydonlari qo'shildi;
  `duplicate_test` endi `images` ni ham nusxalaydi (avval savol rasmlari
  nusxada yo'qolardi)

## 4. Yangi (backend)

Yangi jadvallar (migratsiya `a1c3e5f70b21`, faqat qo'shimcha):
`categories`, `languages`, `courses`, `course_modules`, `lessons`,
`course_enrollments`. `tests` jadvaliga 6 ta nullable ustun qo'shildi
(`category_id`, `language_id`, `description`, `instructions`, `level`,
`cover_image_url`) — mavjud testlar ishlashda davom etadi.

Yangi endpointlar:

```
GET  /api/v1/catalog/navigation        yon menyu (DB dan)
GET  /api/v1/catalog/categories        kategoriyalar + sanoqlar
GET  /api/v1/catalog/languages
GET  /api/v1/catalog/exams             ?category= &language=
GET  /api/v1/catalog/courses           ?category=
GET  /api/v1/catalog/courses/{slug}
GET  /api/v1/catalog/lessons/{id}

GET  /api/v1/me/stats                  dashboard statistikasi
GET  /api/v1/me/continue               "Davom eting"
GET  /api/v1/me/courses
POST /api/v1/me/courses/{id}/enroll
PUT  /api/v1/me/courses/{id}/progress

      /api/v1/admin/categories         CRUD + /order
      /api/v1/admin/languages          CRUD
      /api/v1/admin/courses            CRUD + modullar + darslar
GET   /api/v1/admin/users              PATCH /{id}/role
GET   /api/v1/admin/results
```

Barcha admin endpointlar `AdminOnly` / `AdminOrEditor` ga bog'langan —
URL ni qo'lda o'zgartirish 403 beradi. O'zgarishlar `audit_log` ga yoziladi.

## 4b. Autentifikatsiya (passwordless)

Alohida login/register sahifasi **yo'q** — `app/app/login/` va
`app/admin/login/` o'chirildi. Yagona kirish nuqtasi: landing sahifadagi
modal (`features/auth/AuthModal.tsx`).

| Endpoint | Vazifasi |
|----------|----------|
| `GET /auth/providers` | Qaysi usul sozlangan (modal shuni ko'rsatadi) |
| `GET /auth/google/start` | state + PKCE verifier HttpOnly cookie'ga, Google'ga redirect |
| `GET /auth/google/callback` | code almashish, `id_token` ni JWKS bilan tekshirish, sessiya |
| `POST /auth/telegram/deep-link` | **Asosiy Telegram yo'li** — bot havolasini qaytaradi |
| `POST /auth/telegram/deep-link/claim` | Brauzer poll qiladi; bot tasdiqlagach sessiya beradi |
| `GET /auth/telegram/callback` | Login Widget HMAC (faqat `TELEGRAM_LOGIN_WIDGET=true` bo'lsa) |
| `POST /auth/telegram` | Mini App `initData` (eski oqim, saqlangan) |
| `POST /auth/refresh` | Sessiyani uzaytirish |
| `POST /auth/logout` | Sessiyani bekor qilish |

Sessiya xavfsizligi:

- `inmotion_session` (access) va `inmotion_refresh` — **HttpOnly**, `SameSite=Lax`
- `inmotion_csrf` — JS o'qiydi va `X-CSRF-Token` sarlavhasida qaytaradi
  (double-submit); faqat cookie bilan autentifikatsiya qilingan yozishlar uchun
- **localStorage'da token yo'q**, URL'da token yo'q
- `COOKIE_SECURE=true` productionda majburiy (HTTPS)
- `/auth/telegram` rate-limit bilan himoyalangan (`app/services/rate_limit.py`)
- `next` parametri faqat sayt ichidagi yo'lga ruxsat beradi (open-redirect yo'q)
- Bearer sarlavhasi saqlandi: Telegram Mini App va API testlari shundan foydalanadi

Hisoblar:

- Birinchi kirish = avtomatik ro'yxatdan o'tish (`accounts.get_or_create_user`)
- `User` ↔ `AuthIdentity(provider, provider_user_id)` — bitta foydalanuvchi
  bir nechta provayder ulashi mumkin
- **Email bo'yicha avtomatik birlashtirish yo'q** — test bilan qoplangan
- Admin huquqi faqat DB'dagi `user.role` dan; provayder hech qanday imtiyoz bermaydi

## 5. Yangi (frontend)

Stack o'zgarmadi: **Next.js 14 (App Router) + TypeScript + Tailwind**.
Vite'ga ko'chirilmadi — imtihon dvigateli Next routing'iga bog'langan.

```
components/layout/   AppShell, Sidebar, Header, Logo
components/ui/       Icon, Skeleton, EmptyState, ProgressBar, PageHeader, ...
components/admin/    AdminPage, Field
features/landing/    SiteHeader, LandingHero, CategoryShowcase
features/auth/       AuthModal
features/dashboard/  Hero, StatsRow, ContinueLearning
features/catalog/    CategoryGrid, ExamCardGrid, CourseCardGrid
lib/authClient.ts    cookie sessiya + CSRF (yagona fetch qatlami)
lib/hooks/           useAsync, useTheme, useCurrentUser
lib/catalogApi.ts    public + student klient
lib/adminCatalogApi.ts
types/catalog.ts
```

Layout: **chap sidebar + asosiy kontent**. O'ng ustun butunlay olib
tashlandi, bo'sh grid ustuni qoldirilmadi — `lg:pl-[260px]` dan boshqa
gorizontal joy band qilinmagan.

## 6. Ishga tushirish

```bash
# backend
cd backend && python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
python -m scripts.seed          # demo test (ixtiyoriy)
python -m scripts.seed_catalog  # kategoriya/til taksonomiyasi
uvicorn app.main:app --port 8010

# telegram bot (kirish uchun SHART — alohida terminalda)
cd backend && . .venv/bin/activate && python -m bot.main

# frontend
cd frontend && npm install
BACKEND_URL=http://localhost:8010 npm run dev -- -p 3006
```

> Diqqat: bu mashinada 8000-port boshqa (Django) loyiha tomonidan band.

## 7. Qolgan bo'shliqlar (backend hali yo'q)

| Sahifa | Nima kerak |
|--------|-----------|
| Jonli darslar | jadval modeli + video provayder |
| Savollar banki (talaba) | ochiq savol endpointi (hozir faqat admin) |
| Sertifikatlar | sertifikat modeli va generatsiya |
| To'lovlar / Premium | to'lov provayderi, tarif modeli |
| Bildirishnomalar | notification modeli |
| Google OAuth | Kod tayyor — `.env` ga `GOOGLE_CLIENT_SECRET` qo'shilishi kerak |

Bu sahifalar soxta ma'lumot ko'rsatmaydi — "Tez orada" va nima
yetishmayotganini aniq yozadi.

## 7b. Sozlash kerak bo'lgan qismlar

**Google kirish** hozircha o'chiq (`/auth/providers` → `google: false`), chunki
`.env` da `GOOGLE_CLIENT_SECRET` yo'q. Yoqish uchun:

1. Google Cloud Console → OAuth client (Web application)
2. Authorized redirect URI: `http://localhost:8010/api/v1/auth/google/callback`
   (prod: `https://<domen>/api/v1/auth/google/callback`)
3. `.env` ga: `GOOGLE_CLIENT_SECRET=...` va kerak bo'lsa `GOOGLE_REDIRECT_URI=...`

**Telegram kirish** ishlayapti (`InMotione_bot`) va **domen talab qilmaydi**.

Login Widget `localhost` da «Bot domain invalid» beradi, chunki u
BotFather'da ro'yxatdan o'tgan domenni talab qiladi. Shuning uchun asosiy
yo'l — **bot deep-link** (OAuth Device Flow namunasida):

1. Brauzer `POST /auth/telegram/deep-link` qiladi
2. `t.me/InMotione_bot?start=login_<start_token>` ochiladi
3. Foydalanuvchi botda **Start** bosadi → bot serverda tasdiqlaydi
4. Sahifa `claim` ni poll qiladi va sessiya cookie'larini oladi

Ikki token ataylab ajratilgan: `start_token` Telegram orqali o'tadi va
ommaviy hisoblanadi, `poll_token` esa faqat brauzerda qoladi (DB'da hashi
saqlanadi). Aks holda t.me havolasini ko'rgan kishi sessiyani o'g'irlardi.

> **Bot ishlab turishi shart:** `cd backend && python -m bot.main`
> Bot ishlamasa, foydalanuvchi Start bossa ham hech narsa tasdiqlanmaydi.

Domen paydo bo'lganda Login Widget'ga o'tish: BotFather → `/setdomain`,
keyin `.env` ga `TELEGRAM_LOGIN_WIDGET=true`. Kod ikkala yo'lni ham
qo'llab-quvvatlaydi — `/auth/providers` qaysi birini ishlatishni aytadi.

`FRONTEND_ORIGIN` OAuth qaytish manzilini belgilaydi; lokalda
`http://localhost:3006` (`backend/.env` ildizdagi `.env` ni qoplaydi).

## 8. Ma'lum xatolar (qayta qurishdan OLDIN ham bor edi)

`tests/test_ai_import.py::test_upload_review_and_confirm_flow` va
`tests/test_worker.py::test_enqueue_falls_back_to_inline_without_redis` —
ikkalasi ham AI tushuntirish worker'i inline rejimda `explanation_uz` ni
yozmasligidan. `backup/pre-v2-rebuild-20261029` tarmog'ida ham aynan shu
2 ta test yiqiladi.
