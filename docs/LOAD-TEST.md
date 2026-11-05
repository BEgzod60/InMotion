# Imtihon kuni yuklama sinovi (Phase E)

Maqsad: bitta markaz imtihonida 100–200 o'quvchi bir vaqtda ishlaganda API/DB chidashini **o'lchash**.

## Skript
`backend/scripts/loadtest_exam.py` — N ta o'quvchini simulyatsiya qiladi: `start` → har `--save-every` soniyada `autosave` → `submit`. Natijada endpoint bo'yicha p50/p95/p99 va xatolar.

```bash
cd backend
DATABASE_URL=<staging db> .venv/bin/python -m scripts.loadtest_exam \
  --base https://staging.example --students 150 --duration 600 --save-every 10
```
- O'z "LOADTEST ..." markazini yaratadi (DB'ga to'g'ridan-to'g'ri yozadi) → **faqat staging bazasi**, prod emas.
- Generatorni API serveridan **boshqa mashinada** ishga tushiring.
- Prod nginx'ning `limit_req` chegaralari generator IP'sini ham cheklaydi (bir IP = sinf xonasi). Sinov paytida `limit_req` ni staging'da yumshating yoki bir necha IP'dan ishga tushiring.

## Hozirgi o'lchovlar (faqat dastlabki tekshiruv — quvvat da'vosi EMAS)
Muhit: dasturchi noutbuki (4 yadro, 9 GB), 1 uvicorn worker, PostgreSQL 16 Docker'da, generator shu mashinada, 40 soniya, autosave har 5 s, 40 savol.

| O'quvchilar | endpoint | n | xato | p50 | p95 | p99 |
|---|---|---|---|---|---|---|
| 30 | autosave | 312 | 0 | 20 ms | 29 ms | 35 ms |
| 30 | start | 30 | 0 | 40 ms | 126 ms | 147 ms |
| 150 | autosave | 1267 | 0 | 20 ms | 37 ms | 56 ms |
| 150 | start | 150 | 0 | 67 ms | 463 ms | 653 ms |
| 150 | submit | 150 | 0 | 58 ms | 168 ms | 209 ms |

Xulosa: skript ishlaydi va shu noutbukda 150 o'quvchida xatosiz o'tdi. Bu **ishlab chiqarish quvvati haqida hech narsa isbotlamaydi**: generator va server bir mashinada, sinov 40 s, tarmoq kechikishi yo'q, haqiqiy Redis worker va Telegram navbati yoqilmagan.

## Prod'dan oldin bajarilishi kerak
1. Staging'ni prod bilan bir xil o'lchamda (CPU/RAM/DB) ko'taring.
2. 100, 150, 200 o'quvchi, `--duration` ≥ imtihon uzunligi (masalan 3600 s), `--save-every 10`.
3. Bir vaqtda **start to'lqini** (hamma 1–2 daqiqada kiradi) ni alohida sinang: `start` p95 eng tez yomonlashadi (150 da 463 ms).
4. Sinov davomida kuzating: Postgres ulanishlari (pool 10+10), API CPU, worker navbati uzunligi, nginx 429/502.
5. Maqbul chegaralarni oldindan belgilang, masalan: autosave p95 < 500 ms, submit p95 < 2 s, xato < 0.5 %.
6. Natijani shu faylga sana, konfiguratsiya va raqamlar bilan yozing. Raqam yo'q bo'lsa, "N ta o'quvchini qo'llaydi" demang.

## Qamrab olinmagan
Live-imtihon (`CenterExam`) lobbi/board polling, ota-ona portali, hisobot cron'i (dushanba 04:00 UTC), Telegram yuborish navbati, AI import — alohida stsenariy kerak.
