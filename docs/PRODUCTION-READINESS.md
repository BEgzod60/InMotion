# Prod'ga chiqish tekshiruv ro'yxati

Belgilar: ✅ bajarilgan va tekshirilgan · ⚠️ qisman · ⬜ qilinmagan (sizning harakatingiz kerak).
Batafsil: `DEPLOY.md`, `PHASE-E-SECURITY.md`, `LOAD-TEST.md`, `LEGAL-PRIVACY.md`, `PAYMENTS.md`.

## Bloklovchi (bularsiz chiqmang)
| | Vazifa |
|---|---|
| ✅ | **Next.js 16.4.5 + React 19** (`npm audit --omit=dev`: 0 zaiflik, build o'tdi). Haqiqiy brauzerda sahifalarni ko'zdan kechirish tavsiya etiladi |
| ⬜ | Haqiqiy **domen va server** (hosting joyi huquqiy mahalliylashtirish talabiga mos ekanini yurist bilan tasdiqlang) |
| ⬜ | **HTTPS**: avval HTTP shablon bilan sertifikat, so'ng `nginx/https.conf.template.example` (DEPLOY.md §4) |
| ⬜ | Maxfiylik siyosati + shartlar + rozilik (yurist) va hisobni o'chirish/eksport |
| ⬜ | Staging'da prod o'lchamida yuklama sinovi (`LOAD-TEST.md`) |

## Muhit o'zgaruvchilari (`.env`, repo ildizida)
| | O'zgaruvchi | Talab |
|---|---|---|
| ✅ | `ENVIRONMENT=prod` | Zaif sirlar bilan ilova **ishga tushmaydi** (test bilan tasdiqlangan) |
| ⬜ | `JWT_SECRET` | ≥32 belgi, tasodifiy: `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
| ⬜ | `COOKIE_SECURE=true` | prod'da majburiy |
| ⬜ | `POSTGRES_PASSWORD` | kuchli, faqat harf/raqam/-_ |
| ⬜ | `INMOTION_DOMAIN`, `FRONTEND_ORIGIN` (https), `TELEGRAM_WEBAPP_URL` (https) | haqiqiy domen |
| ⬜ | `ADMIN_EMAILS` | faqat sizning tasdiqlangan Google email'ingiz |
| ⬜ | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` | ota-ona Telegram xabarlari va bot uchun |
| ⬜ | `GOOGLE_CLIENT_ID/SECRET`, `GOOGLE_REDIRECT_URI` | Google Console'dagi bilan bir xil |
| ⬜ | `GEMINI_API_KEY` | AI import uchun (ixtiyoriy) |
| ⬜ | `PAYME_*`, `CLICK_*` | test kabinetda sikl o'tgach, prod kalitlar; `PAYME_TEST_MODE=false` |
| ⬜ | `DEMO_ACCOUNTS_ENABLED` | **qo'ymang** (prod'da o'chiq) |

## Servislar
| | Narsa | Holat |
|---|---|---|
| ✅ | Prod compose lokalda tekshirilgan (2026-11-03), frontend Docker build tuzatilgan | |
| ✅ | Barcha 17 migratsiya bo'sh PostgreSQL 16'da `head`gacha o'tdi (2026-11-05) | |
| ✅ | To'liq test to'plami PostgreSQL'da: 193 o'tdi, 2 ta avvaldan ma'lum yiqilish (SQLite'dagi bilan bir xil) | |
| ⚠️ | **Redis + worker** (Arq): ota-ona hisobotlari (dushanba 04:00 UTC), Telegram navbati, AI tushuntirish. Lokalda **haqiqiy Redis bilan ishga tushirilmagan**; test faqat inline fallback | Staging'da `worker` konteynerini ishga tushirib, navbat va cron'ni ko'ring |
| ⚠️ | **Telegram yuborish** haqiqiy API bilan sinalmagan | Staging'da 1 ta test ota-ona |
| ⚠️ | **Payme/Click** haqiqiy kabinet bilan sinalmagan | `PAYMENTS.md` |
| ⚠️ | 1 uvicorn worker; rate limiter xotirada | Worker oshirishdan oldin Redis limiter |
| ✅ | `alembic upgrade head` `api` ishga tushganda avtomatik bajariladi; birinchi ishga tushirishda logini kuzating | |
| ⬜ | **Zaxira**: `scripts/backup.sh` ni cron'ga qo'ying va **tiklashni** sinab ko'ring | tiklanmagan zaxira zaxira emas |
| ⬜ | Monitoring: `/api/health` uptime tekshiruvi, nginx/api loglari, disk (media + pgdata) | |
| ⚠️ | Media (`/api/media`) `inmotion_media` volume'ida (qayta yaratishda saqlanadi), lekin `backup.sh` uni qamrab olishini tekshiring | zaxiraga media'ni qo'shing |
| ⬜ | `git` branch: `feature/ecosystem-v2` → review → `main` | |

## Birinchi deploy'dan keyin tekshiring
1. `https://<domen>/api/health` → `{"status":"ok","environment":"prod"}`
2. Sign-in (Google + Telegram), admin panelga kirish faqat `ADMIN_EMAILS` uchun.
3. Markaz arizasi → tasdiqlash → o'quvchi taklifi → test topshirish → natija.
4. Ota-ona bog'lanishi (kod yo'li) va portal.
5. nginx 429 ishlashi: `/api/v1/auth/` ga tez-tez so'rov yuborib ko'ring.
6. `curl -I https://<domen>` da `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy` bor.
7. Telegram Mini App haqiqiy telefonda ochiladi (`X-Frame-Options` muammosi bo'lmasa).
