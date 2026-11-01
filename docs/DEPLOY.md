# UPscore — deploy (Docker + Nginx + PostgreSQL)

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
| `UPSCORE_DOMAIN` | `upscore.uz` (masalan) |
| `FRONTEND_ORIGIN` | `https://upscore.uz` |
| `TELEGRAM_WEBAPP_URL` | `https://upscore.uz/app` |
| `GOOGLE_REDIRECT_URI` | `https://upscore.uz/api/v1/auth/google/callback` |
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
docker run --rm -v upscore_letsencrypt:/etc/letsencrypt -v upscore_certbot_www:/var/www/certbot \
  certbot/certbot certonly --webroot -w /var/www/certbot -d $UPSCORE_DOMAIN --agree-tos -m you@example.com
cp nginx/https.conf.template.example nginx/templates/default.conf.template
docker compose --profile prod restart nginx
```
Volume nomi compose project nomi bilan prefikslanadi (odatda `upscore_upscore_letsencrypt`) —
`docker volume ls` bilan tekshiring. Yangilash: `certbot renew` ni cron'ga qo'ying, so'ng nginx'ni reload qiling.

## 5. Mavjud SQLite ma'lumotini ko'chirish (ixtiyoriy)
`backend/README.md` → "PostgreSQL'ga o'tish" 4-qadam (`scripts.sqlite_to_postgres`).
Bo'sh bazadan boshlasangiz kerak emas.

## 6. Zaxira va yangilash
- Zaxira: `./scripts/backup.sh` (cron: `0 2 * * *`).
- Yangilash: `git pull && docker compose --profile prod up -d --build`.
- **`docker compose down -v` ishlatmang** — bazani o'chiradi.

## Eslatma
- Bot long-polling: bir token bilan faqat bitta `bot` konteyneri ishlasin.
- Rasmlar `upscore_media` volume'ida (S3 keyingi bosqich).
- Postgres porti faqat `127.0.0.1` da; tashqariga ochilmaydi.
