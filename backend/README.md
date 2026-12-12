# InMotion — backend

FastAPI + SQLAlchemy 2 (async) + Alembic + Pydantic v2. REST API, auth,
test/taymer logikasi, adaptiv modul tanlash, ball tizimi, admin panel API,
AI-import pipeline, Arq worker va Telegram bot (`bot/`). Texnik topshiriq:
`../SAT test ekrani — texnik topshiriq.docx`.

**Bu skeleton shunchaki fayllar emas — shu muhitda sinovdan o'tgan:**
venv yaratilib, kutubxonalar o'rnatilib, Alembic migratsiyalari generatsiya
qilinib va qo'llanilib, so'ng quyidagilar uchidan-uchigacha ishlatib
tekshirildi:

- Talaba oqimi (`pytest` + haqiqiy `uvicorn` + `curl`): login → mock
  boshlash → RW 1-modul → RW 2-modul (adaptiv) → tanaffus → Math 1-modul →
  Math 2-modul → natija + ball.
- Admin oqimi (`pytest` + haqiqiy `uvicorn`/Next.js dev server +
  built-in brauzer): admin/content_editor login → dashboard → test
  yaratish → modul/savol qo'shish → draft→review→published →
  published'ni tahrirlash bloklangani → nusxa olish → sozlamalarni
  o'zgartirish → audit log → rol cheklovi (content_editor
  `/admin/settings`ga kira olmasligi).
- Telegram bot (`bot/handlers.py`): `_consume_link_token` (bir martalik
  akkaunt-bog'lash tokeni) va `get_or_create_user`/`save_phone`
  `pytest` bilan sinaldi; `bot/main.py`ning Dispatcher/Router
  qurilishi haqiqiy aiogram bilan import qilib tekshirildi.
- AI import (`pytest` + haqiqiy `uvicorn` + `curl -F` multipart +
  built-in brauzer): haqiqiy `.docx` fayl (python-docx bilan yaratilgan)
  yuklandi → qoida-asoslangan parser 3 ta savoldan 2 tasini to'liq, 1
  tasini "javob kaliti topilmadi" belgisi bilan ajratdi → review ekranida
  flagged savol tahrirlanib belgisi olib tashlandi → "Hammasini
  tasdiqlash" bosilib `questions` jadvaliga yozildi → worker
  (Redis'siz, inline fallback orqali) har savol uchun tushuntirish yozdi.
  Shu tekshiruv paytida bitta haqiqiy bag topilib tuzatildi: bir xil
  fayl boshqa modulga biriktirib qayta yuklansa, fayl-xesh keshi eski
  (bog'lanmagan) importni qaytarib, yangi modulni e'tiborsiz qoldirar
  edi — endi kesh zarbasida ham `module_id` bog'lanadi.
- Worker (`pytest`): `recompute_median_times` (faqat to'g'ri javob
  berganlar orasidan median, kamida 20 ta namunadan keyin),
  `generate_explanation`, va Redis ishlamaganda `enqueue()`ning darhol
  inline bajarishga o'tishi — barchasi sinaldi.

## Ishga tushirish

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env            # kerak bo'lsa qiymatlarni to'ldiring

alembic upgrade head            # jadvallarni yaratadi (default: SQLite, inmotion.db)
python -m scripts.seed          # admin-dev/editor-dev akkauntlari + demo test

uvicorn app.main:app --reload --port 8000   # http://localhost:8000/docs
```

> **Diqqat, port 8000**: agar kompyuteringizda boshqa loyiha (masalan,
> Docker'dagi Django) shu portni band qilib turgan bo'lsa, `uvicorn`
> boshqa portda (masalan `--port 8001`) ishga tushiring va frontend'da
> `BACKEND_URL`ni mos ravishda sozlang (`../frontend/README.md`ga qarang)
> — aks holda frontend'ning `/api` proxy so'rovlari noto'g'ri servisga
> ketishi mumkin (shu loyihani sinashda aynan shu holat yuz berdi).

Swagger: `http://localhost:8000/docs`. Sinov uchun Telegram kerak emas —
`POST /api/v1/auth/dev-login?telegram_id=...` dev/test muhitida ishlaydi
(`ENVIRONMENT=prod` bo'lsa o'chadi). Seed skript ikkita dev-staff
akkaunt yaratadi: `admin-dev` (rol: `admin`) va `editor-dev` (rol:
`content_editor`) — admin panelga shular bilan kiring.

### Telegram bot

```bash
# .env da TELEGRAM_BOT_TOKEN to'ldirilgan bo'lishi kerak
python -m bot.main
```

Bot va backend bitta bazani ishlatadi (`app.core.database`), shuning
uchun bot orqali ro'yxatdan o'tgan talaba mini app'da ham xuddi shu
akkaunt bilan ko'rinadi. **Bitta `TELEGRAM_BOT_TOKEN` uchun bir vaqtda
ham long-polling bot (`bot/main.py`), ham webhook ishlatmang** — Telegram
yangilanishlarni faqat bitta transport orqali yuboradi, ikkalasi
ishlaganda xabarlar tasodifiy yo'qoladi.

### Worker (Arq)

```bash
# .env da REDIS_URL to'g'ri bo'lishi kerak (default: redis://localhost:6379/0)
arq app.worker.main.WorkerSettings
```

Redis ishga tushirilmagan bo'lsa ham backend to'liq ishlayveradi: fon
ishlari (`app/worker/queue.py:enqueue`) Redis topilmasa avtomatik
ravishda **darhol, so'rov ichida** bajariladi — hech narsa yo'qolmaydi,
shunchaki asinxronlik yo'qoladi. Haqiqiy fon-navbat (AI import paytida
UI bloklanmasligi, median'ning kechasi hisoblanishi) uchun Redis +
alohida `arq` jarayoni kerak.

Jadval (`app/worker/jobs.py`):

| Job | Qachon ishlaydi |
|---|---|
| `generate_explanation(question_id)` | AI import tasdiqlangandan keyin, har savol uchun |
| `recompute_median_times()` | Har kuni soat 03:00 (cron) — tech spec: "Median kechasi bir marta" |
| `notify_telegram(chat_id, text)` | Hali hech qayerdan chaqirilmaydi — kelgusidagi eslatma (streak, natija tayyor) xabarlari uchun tayyor |

### AI import (`/admin/imports`)

```
.docx yuklash → lokal parsing (python-docx, "pandoc"ning o'rnini
bosadi) → qoida-asoslangan ajratish (regex: "1.", "A)"-"D)", "Javob:")
→ qoida yetmagan qismlar uchun AI-assist (faqat GEMINI_API_KEY
sozlangan bo'lsa — aks holda shunchaki "qo'lda tekshiring" deb
belgilanadi) → avtomatik tekshiruv (4 variant, A-D javob, SPR son
format, takroriy savol) → review ekrani (flagged birinchi) →
"Hammasini tasdiqlash" → questions jadvaliga yozish + fon rejimida
tushuntirish generatsiyasi.
```

`GEMINI_API_KEY` sozlanmagan bo'lsa (bu loyihada sozlanmagan):
qoida-asoslangan parser toza formatlangan faylning aksariyat qismini
baribir to'g'ri ajratadi (tech spec: "Toza formatlangan fayllarda
savollarning katta qismi shu yerda tayyor bo'ladi"); faqat qoida
ishlamagan savollar "flagged" bo'lib qoladi va muharrir qo'lda
to'ldiradi, tushuntirishlar esa qisqa shablon matn bilan qoralama
sifatida yoziladi (`app/services/ai_import/ai_client.py:NullAIClient`).
Kalit qo'shilsa, `GeminiAIClient` avtomatik ishga tushadi — kod
o'zgartirish shart emas.

Fayl xeshi bo'yicha kesh: bir xil `.docx` qayta yuklansa, qayta
tahlil qilinmaydi — mavjud importni qaytaradi (agar u hali modulga
biriktirilmagan bo'lsa va endi modul ko'rsatilsa, shuni biriktiradi).

## Testlar

```bash
pytest          # tests/ — attempt oqimi, admin API, bot akkaunt-bog'lash
ruff check app bot scripts tests --ignore FA100  # lint
```

## Muhim arxitektura qarorlari

- **Taymer serverda**: har `ModuleSession.deadline` server tomonidan
  hisoblanadi; klient faqat ko'rsatadi. `save_answer`/`submit_module`
  deadline o'tganini serverda tekshiradi (tech spec: "vaqt va javoblar
  haqidagi haqiqat serverda").
- **Adaptiv modul, admin-tunable**: 1-modul tugagach bo'sag'a
  (`rw_hard_threshold`/`math_hard_threshold`) bo'yicha 2-modul
  (`easy`/`hard`) tanlanadi. Bo'sag'a `app_settings` jadvalida saqlanadi
  (`app/services/settings_service.py`) — admin panelda (`/admin/settings`)
  o'zgartirilsa, keyingi urinishlarda darhol qo'llanadi, qayta deploy
  shart emas.
- **Sessiya: 15 daqiqalik access token + refresh cookie**. Mock 134 daqiqa
  davom etadi, ya'ni access token test o'rtasida bir necha marta tugaydi —
  shuning uchun `POST /auth/refresh` httpOnly cookie'dagi refresh token
  bilan jimgina yangi token beradi (`app/services/sessions.py`). Refresh
  token JWT emas, shuning uchun bekor qilish — oddiy qator o'chirish;
  bazada faqat xeshi saqlanadi; **har ishlatilganda almashtiriladi** va
  eski tokeni qayta taqdim etilsa, sessiya butunlay bekor qilinadi.
  Klient tomonda parallel 401'lar bitta refresh'ni baham ko'radi
  (`lib/studentApi.ts`) — aks holda ular bir-birining tokenini
  bekor qilib qo'yardi.
- **Admin rollari**: `app/api/deps.py:require_roles()` — `AdminOrEditor`
  (testlar/savollar: admin + content_editor) va `AdminOnly` (dashboard,
  sozlamalar, audit log — tech spec: "to'lov va foydalanuvchi
  ma'lumotlarini ko'rmaydi" content_editor uchun).
- **Published test muzlatiladi**: `status="published"` bo'lgan testning
  modul/savollarini to'g'ridan-to'g'ri o'zgartirib bo'lmaydi (409) —
  `POST /admin/tests/{id}/duplicate` orqali draft nusxa olinadi (tech
  spec: "published test faqat nusxa orqali o'zgartiriladi").
- **Audit log**: har bir admin yozuvi (`test.create/update/duplicate`,
  `settings.update`) `audit_log` jadvaliga `actor_id` + before/after bilan
  yoziladi (`app/services/settings_service.py:log_action`).
- **Akkaunt bog'lash (bot ↔ Google)**: `POST /users/me/link-telegram/token`
  10 daqiqalik bir martalik `LinkToken` beradi; bot `/start link_<token>`
  orqali shu tokenni iste'mol qilib, Telegram identifikatorini joriy
  akkauntga qo'shadi (`bot/handlers.py:_consume_link_token`). Tech spec
  Redis bilan 10-daqiqalik TTL talab qiladi — bu yerda `expires_at` ustunli
  DB jadvali bilan bir xil xatti-harakat (bir martalik, muddatli) olingan,
  Redis'siz.
- **Ball (points)**: `points_ledger` jadvali `(user_id, reason, ref_id)`
  bo'yicha unique — qayta yuborilgan so'rov ball qo'shmaydi
  (`app/services/points.py`).
- **SQLite dev / Postgres prod**: `DATABASE_URL` orqali almashtiriladi.
  SQLite datetime'larni timezone'siz qaytaradi — `app/core/time.py:as_aware()`
  buni UTC deb hisoblab solishtiradi, `app/schemas/common.py:UtcDatetime` esa
  API javoblarida har doim UTC belgisi bo'lishini kafolatlaydi (naive ISO
  satrni brauzer *mahalliy* vaqt deb o'qiydi va taymer buziladi).
- **Bitta savolga bitta javob qatori**: `answers` jadvalida
  `(module_session_id, question_id)` unique — autosave har bosishda yozgani
  uchun bir vaqtda kelgan ikki yozuv dublikat qator yaratib qo'yardi, keyin
  esa o'sha savolga har bir saqlash 500 bilan yiqilardi. Endi ikkinchi yozuv
  IntegrityError'ni ushlab, mavjud qatorni yangilaydi.

## Admin API (`/api/v1/admin/...`)

| Endpoint | Rol | Vazifa |
|---|---|---|
| `GET /admin/dashboard` | admin | bugungi ro'yxatdan o'tganlar, boshlangan/tugatilgan mocklar |
| `GET/POST /admin/tests`, `PATCH /admin/tests/{id}` | admin+editor | test CRUD, draft→review→published |
| `POST /admin/tests/{id}/duplicate` | admin+editor | published testdan draft nusxa |
| `POST /admin/tests/{id}/modules`, `GET .../modules` | admin+editor | modul qo'shish/ro'yxat |
| `POST/PATCH/DELETE /admin/modules/{id}/questions`, `/admin/questions/{id}` | admin+editor | savol CRUD |
| `GET /admin/questions` | admin+editor | bank qidirish+filtr (bo'lim/domen/qiyinlik/tur) + statistika |
| `GET/PUT /admin/settings` | admin | adaptiv bo'sag'alar, AI model nomi |
| `GET /admin/audit-log` | admin | kim/qachon/nimani o'zgartirdi |
| `POST /auth/refresh` | cookie | access tokenni jimgina yangilaydi (rotatsiya bilan) |
| `POST /auth/logout` | cookie | sessiyani bekor qiladi va cookie'ni o'chiradi |
| `GET /time` | hamma | taymer sinxronizatsiyasi uchun server vaqti |
| `GET /attempts` | talaba | o'z urinishlari (tugallanmagan/tugagan) |
| `POST /admin/imports` (multipart) | admin+editor | `.docx` yuklash → qoralama savollar |
| `GET /admin/imports`, `/admin/imports/{id}` | admin+editor | import ro'yxati/tafsiloti |
| `PATCH .../drafts/{id}`, `POST .../drafts/{id}/reject` | admin+editor | qoralamani tahrirlash/rad etish |
| `POST /admin/imports/{id}/confirm` | admin+editor | qolgan qoralamalarni `questions`ga yozish |

## Savol mazmuni: formulalar va rasmlar

- **Rasmlar**: `.docx` ichidagi inline rasmlar chiqarib olinadi, matnda
  `[IMG_1]`, `[IMG_2]` ... belgilari qoladi, fayllar
  `app/services/media.py` orqali saqlanadi va `/api/media/questions/...`
  dan beriladi. Fayl nomi — mazmun xeshi, ya'ni bir xil rasm ikki marta
  saqlanmaydi. Tech spec buni S3'da (presigned URL bilan) talab qiladi —
  `store_image()` almashtirish uchun yagona nuqta.
- **Formulalar**: Word tenglamalari (OMML) avtomatik LaTeX'ga
  **aylantirilmaydi**. Buzib o'girilgan formula — yo'qolganidan ham
  yomonroq, shuning uchun bunday savol `[FORMULA]` belgisi bilan
  "flagged" bo'ladi va muharrir LaTeX'ni qo'lda kiritadi (`$...$` yoki
  `$$...$$`). Talaba tomonda u KaTeX bilan render bo'ladi.
- Jadvallardagi savollar ham o'qiladi (savol banklarida keng tarqalgan).

## Hali qilinmagan (texnik topshiriqdan, keyingi bosqichlar)

- OMML → LaTeX avtomatik konvertatsiyasi (hozir qo'lda kiritiladi).
- Rasmlarni S3'ga ko'chirish (hozir lokal `media/` papkasi).
- Yuklangan `.docx` faylning o'zi saqlanmaydi (faqat xeshi).
- Worker: `notify_telegram` hali hech qanday hodisadan avtomatik
  chaqirilmaydi (streak/natija eslatmalari uchun tayyor, lekin
  trigger yo'q); AI-assist eskalatsiyasi (`structure_block`) real
  Gemini kaliti bilan sinalmagan (kod yozilgan, lekin bu muhitda
  `GEMINI_API_KEY` yo'q).
- To'lovlar tasdig'i, ustozlar/referallar (`teachers`, `referrals`,
  `payments` jadvallari hali yo'q — `User.referred_by_teacher_id` hozircha
  shunchaki referral kodini saqlaydi).
- Google OAuth (bot tomonidagi `link_<token>` qabul qilish tayyor, lekin
  tokenni so'raydigan Google-login tomoni hali yo'q).
- Haqiqiy ball jadvali (hozir `app/services/scoring.py` — chiziqli
  taxmin; pilot natijalaridan keyin almashtiriladi).
- Haqiqiy savollar banki (seed faqat 3 ta demo savol/modul beradi; real
  mock uchun 27/22 ta savol kerak — tech spec "Kontent hajmi"; AI import
  orqali haqiqiy savol bankini to'ldirish endi mumkin).

## Docker (keyingi qadam)

Tech spec barcha servislarni Docker'da ishlatishni talab qiladi
(`docker-compose.yml`). Bu MVP skeleton hali Dockerfile'siz — lokal
Python venv bilan ishlaydi; production uchun Postgres + Redis + bu
servisni (va botni alohida konteyner sifatida) konteynerlashtirish
keyingi qadam.


## PostgreSQL'ga o'tish (deploydan oldin)

Dev'da SQLite (`inmotion.db`) ishlatiladi. Production uchun PostgreSQL tayyor:
`DATABASE_URL`ni o'zgartirish yetarli (`postgres://` va `postgresql://`
ko'rinishlari ham qabul qilinadi), connection pool avtomatik sozlanadi.

1. **Zaxira oling:** `python -m scripts.backup_db` (SQLite uchun xavfsiz,
   API ishlab turganda ham; PostgreSQL uchun `pg_dump -Fc`). Fayllar
   `backups/` ga tushadi (git'ga kirmaydi), oxirgi 14 tasi saqlanadi.
2. **Bazani ko'taring:** repo ildizida `.env`ga `POSTGRES_PASSWORD` yozing va
   `docker compose up -d db`. Ma'lumotlar `inmotion_pgdata` volume'ida; port
   faqat `127.0.0.1` ga ochiladi. **`docker compose down -v` ishlatmang** —
   u bazani o'chiradi.
3. **Sxemani yarating:** `DATABASE_URL=postgresql+asyncpg://inmotion:<parol>@127.0.0.1:5433/inmotion alembic upgrade head`
4. **Ma'lumotni ko'chiring:**
   `python -m scripts.sqlite_to_postgres --target postgresql+asyncpg://inmotion:<parol>@127.0.0.1:5433/inmotion`
   Skript SQLite'ni faqat o'qiydi, bo'sh bo'lmagan bazaga yozishni rad etadi,
   hammasini bitta tranzaksiyada ko'chiradi va qatorlar sonini solishtiradi.
5. `backend/.env`da `DATABASE_URL`ni yangilab, API va botni qayta ishga tushiring.
