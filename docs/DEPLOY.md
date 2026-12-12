# InMotion — deploy (Docker + Nginx + PostgreSQL)

Servislar: `db` (PostgreSQL 16), `redis`, `api` (FastAPI), `worker` (Arq),
`bot` (Telegram, long polling), `frontend` (Next.js), `nginx` (80/443).
`db` bundan oldin ham bor edi; qolganlari `prod` profilida.

## 1. Serverni tayyorlash
Docker + compose o'rnating, 80/443 portlarni oching, domen A-yozuvini serverga yo'naltiring.

## 2. `.env` (repo ildizida)
`cp .env.example .env` va to'ldiring:

| O'zgaruvchi | Prod qiymati |
|---|---|
| `ENVIRONMENT` | `prod` (dev-login o'chadi) |
| `COOKIE_SECURE` | `true` |
| `POSTGRES_PASSWORD` | kuchli, faqat harf/raqam/`-_` |
| `JWT_SECRET` | `python3 -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `INMOTION_DOMAIN` | `inmotion.uz` (masalan) |
| `FRONTEND_ORIGIN` | `https://inmotion.uz` |
| `TELEGRAM_WEBAPP_URL` | `https://inmotion.uz/app` |
| `GOOGLE_REDIRECT_URI` | `https://inmotion.uz/api/v1/auth/google/callback` |
| `ADMIN_EMAILS` | sizning Google emailingiz (admin roli olish uchun) |

Google Console'da shu redirect URI va origin'ni ro'yxatdan o'tkazing; BotFather'da
`/setdomain` va Mini App URL'ni sozlang.

## 3. Ishga tushirish
```bash
docker compose --profile prod up -d --build
docker compose --profile prod logs -f api     # migratsiya + seed + uvicorn
```
`api` ishga tushganda `alembic upgrade head`, `seed_catalog`, `seed_directions`
(idempotent) avtomatik ishlaydi. Demo akkauntlar (`seed.py`) prod'da ishlatilmaydi.

## 4. HTTPS (Let's Encrypt)
Avval HTTP bilan ko'tarilgan bo'lishi kerak (3-qadam), keyin:
```bash
docker run --rm -v inmotion_letsencrypt:/etc/letsencrypt -v inmotion_certbot_www:/var/www/certbot \
  certbot/certbot certonly --webroot -w /var/www/certbot -d $INMOTION_DOMAIN --agree-tos -m you@example.com
cp nginx/https.conf.template.example nginx/templates/default.conf.template
docker compose --profile prod restart nginx
```
Volume nomi compose project nomi bilan prefikslanadi (odatda `inmotion_inmotion_letsencrypt`) —
`docker volume ls` bilan tekshiring. Yangilash: `certbot renew` ni cron'ga qo'ying, so'ng nginx'ni reload qiling.

## 5. Mavjud SQLite ma'lumotini ko'chirish (ixtiyoriy)
`backend/README.md` → "PostgreSQL'ga o'tish" 4-qadam (`scripts.sqlite_to_postgres`).
Bo'sh bazadan boshlasangiz kerak emas.

## 6. Zaxira va yangilash
- Zaxira: `./scripts/backup.sh` (cron: `0 2 * * *`).
- Yangilash: qo'lda `./scripts/deploy.sh` yoki avtomatik, GitHub orqali (§7).
- **`docker compose down -v` ishlatmang** — bazani o'chiradi.

## Eslatma
- Bot long-polling: bir token bilan faqat bitta `bot` konteyneri ishlasin.
- Rasmlar `inmotion_media` volume'ida (S3 keyingi bosqich).
- Postgres porti faqat `127.0.0.1` da; tashqariga ochilmaydi.

## 7. GitHub orqali avtomatik yangilanish (CI/CD)
```
git push (PR)  ──► CI: backend testlar (SQLite + PostgreSQL), frontend tsc + build, compose/skript tekshiruvi
merge → main   ──► shu CI ──► server: scripts/deploy.sh ──► tashqaridan /api/health tekshiruvi
```
`deploy.sh`: bazani zaxiralaydi → kodni yangilaydi → `docker compose up -d --build` (migratsiyalar `api` ishga
tushganda avtomatik) → `/api/health` kutadi → `deploy.log` ga yozadi. Bir vaqtda ikki deploy ishlamaydi (`flock`).

**Kundalik ish tartibi (deploydan keyin ham):**
1. Lokalda `git checkout -b feature/nom`, o'zgartiring, sinang.
2. `git push` → GitHub'da Pull Request oching; CI avtomatik yuradi (qizil bo'lsa merge qilmang).
3. `main` ga merge → `test.inmotion.uz` bir necha daqiqada yangilanadi (Actions tabida ko'rasiz).

**Qaytarish (rollback):** GitHub → Actions → *Deploy* → *Run workflow* → `ref` ga oxirgi yaxshi commit SHA yoki tegni yozing.
Favqulodda holatda `skip_ci` ni belgilang. Yoki serverda: `./scripts/deploy.sh <sha>`. Kod qaytadi, lekin **migratsiyalar
orqaga qaytmaydi**: ustun o'chiradigan/nomini o'zgartiradigan migratsiyani avval staging'da sinang. Baza buzilgan bo'lsa
`./scripts/restore.sh` (§8).

### Bir martalik sozlash
**Serverda:**
1. Deploy foydalanuvchisi yarating, Docker guruhiga qo'shing (`sudo usermod -aG docker deploy`), `sudo systemctl enable docker`.
2. `git clone https://github.com/dilshodmuxtorov/inmotion.git` (private bo'lsa: GitHub → Settings → Deploy keys da *read-only* kalit).
3. `.env` ni to'ldiring (§2), keyin `./scripts/server-setup.sh` (tekshiradi va kechasi 02:00 zaxira cron'ini o'rnatadi).
4. Birinchi marta qo'lda: `docker compose --profile prod up -d --build`, HTTPS (§4).
5. Deploy uchun alohida SSH kalit: lokalda `ssh-keygen -t ed25519 -f deploy_key -N ""`; `deploy_key.pub` ni serverdagi `~/.ssh/authorized_keys` ga qo'shing, `deploy_key` ni GitHub secret'ga bering va lokal nusxani o'chiring.

**GitHub'da** (repo → Settings):
1. *Environments* → `production` yarating (xohlasangiz *Required reviewers* qo'shing: har deploy oldidan tasdiq so'raydi).
2. *Secrets and variables → Actions* → Secrets:

| Secret | Qiymat |
|---|---|
| `DEPLOY_HOST` | server IP yoki `test.inmotion.uz` |
| `DEPLOY_USER` | SSH foydalanuvchi |
| `DEPLOY_PATH` | serverdagi loyiha yo'li, masalan `/home/deploy/inmotion` |
| `DEPLOY_SSH_KEY` | `deploy_key` (yopiq) mazmuni |
| `DEPLOY_KNOWN_HOSTS` | lokalda `ssh-keyscan -t ed25519 <host>` natijasi |
| `DEPLOY_URL` | `https://test.inmotion.uz` (deploydan keyingi tashqi health-check uchun) |

3. *Branches* → `main` uchun qoida: *Require a pull request* va *Require status checks* (`backend`, `backend-postgres`, `frontend`, `config`). Shunda CI'dan o'tmagan kod `main` ga tusha olmaydi.
4. `.env` hech qachon GitHub'ga tushmaydi (`.gitignore`) va deploy unga tegmaydi. `.env` ni o'zgartirsangiz serverda `docker compose --profile prod up -d`.

### Qoidalar
- Serverda kodni **qo'lda tahrirlamang**; deploy `--ff-only`, to'qnashsa to'xtaydi (hech narsani ustidan yozmaydi).
- Staging (`test.`) va prod uchun alohida server/papka, alohida `.env` va **alohida Telegram bot tokeni**. Prod uchun `main` o'rniga, masalan, `release` branch yoki tegdan deploy qilishni xohlasangiz, `deploy.yml` dagi `branches`/`REF` ni o'zgartirasiz.
- Dependabot haftalik PR ochadi (pip, npm, Actions, Docker); Next.js major yangilanishi ataylab o'chirilgan (PHASE-E-SECURITY.md №1).

## 8. PostgreSQL: zaxira, tiklash, ma'lumot ko'chirish
- Serverda baza avtomatik bo'sh Postgres'dan boshlanadi: `api` ishga tushganda `alembic upgrade head`. Dev ma'lumotini (test foydalanuvchilar) ko'chirish **shart emas**.
- Zaxira: `./scripts/backup.sh` (cron `0 2 * * *`, oxirgi 14 ta). Dump'ni serverdan tashqariga ham nusxalang.
- Tiklash: `./scripts/restore.sh backups/inmotion_<sana>.dump` (avval joriy holatning zaxirasini oladi, baza nomini yozib tasdiqlash so'raydi). Tiklashni staging'da bir marta sinab qo'ying.
- Lokal SQLite → Postgres ko'chirish (faqat kerak bo'lsa): `backend/README.md` "PostgreSQL'ga o'tish". Skript migratsiya yozgan standart tariflarni (`center_plans`) almashtiradi, boshqa to'ldirilgan jadval bo'lsa to'xtaydi.
- Media (`inmotion_media` volume) dump'ga kirmaydi; uni alohida zaxiralang.
