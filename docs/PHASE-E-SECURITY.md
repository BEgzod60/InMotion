# Phase E — xavfsizlik tekshiruvi (2026-11-05)

Qamrov: backend (FastAPI), nginx, docker-compose, frontend bog'liqliklari.
Usul: kodni o'qish + avtomatik authz testlar + bog'liqliklar auditi.
**Bu mustaqil pentest emas.** Tashqi pentest hali qilinmagan.

## Avtomatik tekshiruvlar (`backend/tests/test_security_sweep.py`)
OpenAPI'dagi **barcha 193 operatsiya** har testda aylanib chiqiladi, shuning uchun yangi route'lar o'zi qamraladi:

| Test | Nimani kafolatlaydi |
|---|---|
| anonymous | Ochiq ro'yxatdan tashqari hamma route tokensiz → 401 |
| public list | Ochiq route'lar aynan ko'rib chiqilgan ro'yxat (`PUBLIC`); yangisi qo'shilsa test yiqiladi |
| admin | 62 ta `/admin/*` route: student va markaz egasi → 403 (admin-only qismlarda content_editor ham) |
| centre | 51 ta `/education/centers/{id}/*` route: begona, boshqa markaz egasi, boshqa markaz studenti → 403/404 |
| no-crash | Bo'sh kirishda hech bir route 5xx qaytarmaydi |

Cheklov: `/education/tests/{id}/start`, `/education/attempts/{id}/*` kabi **foydalanuvchiga bog'langan** route'lar markaz id'siz, ularning egalik tekshiruvi `test_education.py` / `test_guardians.py` dagi qo'lda yozilgan testlarda.

## Tuzatilganlar
1. **Prod'da zaif sirlar bilan ishga tushish.** `JWT_SECRET=change-me` bilan prod'ga chiqsa, har kim admin token yasay olardi (compose faqat bo'sh emasligini tekshirardi). Endi `ENVIRONMENT=prod` da `JWT_SECRET` ≥32 belgi va `COOKIE_SECURE=true` bo'lmasa ilova ishga tushmaydi (`app/core/config.py`, `tests/test_prod_config.py`).
2. **AI import yuklashi** butun faylni xotiraga o'qib keyin hajmni tekshirardi. Endi chegara +1 bayt o'qiladi (`admin_imports.py`).
3. **nginx**: `Referrer-Policy`, `Permissions-Policy`, IP bo'yicha `limit_req` (umumiy 30 r/s burst 60; `/api/v1/auth/` 10 r/s burst 40, 429 qaytaradi). Chegaralar sinf xonasi bitta NAT ortida ekanini hisobga olib keng qo'yilgan. Sintaksis `nginx -t` bilan tekshirilgan.
4. Test muhiti PostgreSQL'da ishlashi uchun `NullPool` (faqat `ENVIRONMENT=test`).

## Ochiq (siz hal qilasiz)
| # | Xavf | Tavsiya |
|---|---|---|
| 1 | **Next.js 14.2.x da kritik zaifliklar** (`npm audit`: DoS, `rewrites` orqali SSRF/request smuggling, cache poisoning; tuzatish `next@16` — major). `/api` proksi aynan `rewrites` orqali ishlaydi | Prod'dan oldin Next'ni yangilang (alohida vazifa, UI'ni qayta tekshirish kerak). Vaqtincha: nginx `/api/` ni to'g'ridan-to'g'ri `api`ga yo'naltiradi (shunday), `rewrites` faqat dev'da kerak |
| 2 | Rate limiter **jarayon xotirasida**. Hozir 1 uvicorn worker, shuning uchun to'g'ri. Worker soni oshsa limit ko'paya boradi | Workerlarni ko'paytirishdan oldin Redis hisoblagichiga o'tkazing |
| 3 | `X-Forwarded-For` ga ishonish faqat nginx ortida xavfsiz (nginx uni *ustidan yozadi*). `api` porti compose'da tashqariga ochilmagan | `api` ni hech qachon `ports:` bilan ochmang |
| 4 | CSP yo'q | Avval `Content-Security-Policy-Report-Only` bilan yoqing (Next inline skriptlari uchun nonce kerak) |
| 5 | `X-Frame-Options: SAMEORIGIN` Telegram Mini App'ni web-klientda ochishga xalaqit berishi mumkin | Haqiqiy Telegram'da (mobil + web) sinab ko'ring; kerak bo'lsa `frame-ancestors` CSP bilan almashtiring |
| 6 | .docx/.pdf/.xlsx **foydalanuvchi fayllarini parse qilish** (10 MB gacha): zip-bomb / xotira tugashi sinalmagan | Parse'ni worker'da, xotira chegarasi bilan ishlating; ochilgan hajmga limit qo'ying |
| 7 | `alembic check`: eski kurs/review jadvallarida model↔migratsiya farqi (`created_at` NOT NULL, `uq_enrollment_once`). Education jadvallarida farq **yo'q** | Alohida migratsiya bilan tekislang (mavjud migratsiyalarga tegmang) |
| 8 | To'lov webhook'lari (Payme/Click) imzo/Basic auth + `safe_equal` bilan himoyalangan, lekin **haqiqiy kabinet bilan sinalmagan** | Test kabinetida to'liq sikl o'tkazing |
| 9 | Telegram yuboruvchi faqat mock bilan sinalgan | Haqiqiy bot token bilan staging'da sinang |
| 10 | Demo akkauntlar prod'da o'chiq (default), `DEMO_ACCOUNTS_ENABLED` ni prod `.env`ga qo'ymang | Tekshiruv ro'yxatida |
| 11 | Python bog'liqliklar auditi (`pip-audit`) o'rnatilmagan, o'tkazilmagan | CI'ga qo'shing |

## Allaqachon yaxshi (o'qib tasdiqlandi)
Access token HttpOnly cookie + CSRF double-submit; refresh token faqat hash bilan saqlanadi; rol DB'dan olinadi (Google/Telegram rol bermaydi); markazlararo kirishda 404 (mavjudlik oshkor bo'lmaydi); logo yuklash magic-bytes bilan, SVG rad etiladi; bulk/import yuklashlarda hajm chegaralari; taklif havolasi hash bilan; Postgres porti faqat loopback.
