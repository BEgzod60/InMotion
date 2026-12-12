---
description: Context for trigger phrase 'inmotion legenra'
globs: "*"
---

# InMotion Loyihasi Holati va Server Xotirasi ("inmotion legenra")

Foydalanuvchi "inmotion legenra" deb yozganda yoki InMotion deploy holati haqida so'raganda ushbu xotirani darhol esla:

## 1. Server Ma'lumotlari:
- **IP:** `2.31.150.6` (Hetzner Cloud VPS)
- **User:** `root`
- **Loyiha yo'li:** `/root/InMotion`
- **Domain:** `inmotion.uz`

## 2. Loyiha va Stack Holati (Barchasi sozlangan va ishlamoqda):
- **Branch:** `feature/account-data-and-next16` (commit `562b16f` - Next.js 16.4.5, React 19).
- **PostgreSQL 16:** Docker konteynerida (`inmotion-db-1`) faol va sog'lom (`healthy`). Port 5433 hostga ulangan.
- **Redis 7:** `inmotion-redis-1` (healthy).
- **Backend:** FastAPI `inmotion-api-1` (healthy), migratsiyalar head ga yetgan, kataloglar seed qilingan.
- **Frontend:** Next.js `inmotion-frontend-1` build bo'lgan va 3000 portda lokalda ishlayapti.
- **Worker:** `inmotion-worker-1` ishlamoqda.
- **Nginx:** `inmotion-nginx-1` 80 va 443 portlarda eshitmoqda.

## 3. CI/CD Holati:
- GitHub Actions Secrets (`DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_PATH`, `DEPLOY_URL`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`) to'liq o'rnatilgan.
- Serverda GitHub token (maxfiy, repo ichida saqlanmaydi) bilan repo clone qilingan.

## 4. Hozirgi holat / Kutilayotgan ish:
- Server egasi Hetzner Cloud panelidan **Port 80 (HTTP)** va **Port 443 (HTTPS)** inbound firewall qoidalarini ochishi kerak.
- Portlar ochilishi bilan:
  1. Let's Encrypt SSL sertifikatini olish (`certbot`).
  2. Nginx HTTPS shablonini (`nginx/https.conf.template.example` -> `nginx/templates/default.conf.template`) faollashtirish.
