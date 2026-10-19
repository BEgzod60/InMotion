# UPscore — frontend

Next.js (App Router, TypeScript, Tailwind) — talaba ilovasi, Telegram mini app
va admin panel (`/admin`). Texnik topshiriq:
`../SAT test ekrani — texnik topshiriq.docx`.

**Bu skeleton sinovdan o'tgan**: Node.js 20 bilan `npm install`,
`npm run build` va `npm run lint` muvaffaqiyatli bajarildi. Bundan tashqari
admin panel (`/admin/*`) haqiqiy backend'ga ulangan holda built-in
brauzerda qo'lda sinaldi: login (admin va content_editor rollari), bosh
sahifa statistikasi, test yaratish, modul va savol qo'shish,
draft→review→published o'tishlari, published testni tahrirlab bo'lmasligi,
nusxa olish, sozlamalarni o'zgartirish va rol cheklovi (content_editor
`/admin/settings`ga kira olmasligi) — hammasi real vaqtda ishlagani
tasdiqlandi. AI import sahifasi (`/admin/imports`) ham haqiqiy `.docx`
fayl (`curl -F` orqali yuklangan) bilan sinaldi: flagged savolni
to'g'rilash, rad etish va "Hammasini tasdiqlash" — barchasi brauzerda
amalda ishlab, backend'da savollar + avtomatik tushuntirishlar bilan
yozilgani tasdiqlandi.

## Ishga tushirish

```bash
npm install
npm run dev
```

Node.js (≥18, tavsiya: 20 LTS) kerak — https://nodejs.org. Ushbu
kompyuterda tizim bo'yicha `node`/`npm` PATH'da emas edi (tekshiruv uchun
Node 20 vaqtincha yuklab olinib, keyin o'chirildi), shuning uchun
`node_modules/` yo'q — birinchi marta `npm install` qiling.

### Backend bilan bog'lash

`next.config.mjs` `/api/*` so'rovlarini `BACKEND_URL` (default:
`http://localhost:8000`) ga proxy qiladi. Agar backend boshqa portda
ishlasa (masalan, 8000-port boshqa loyiha tomonidan band bo'lsa — bu
sinov paytida aynan shunday bo'ldi):

```bash
BACKEND_URL=http://127.0.0.1:8001 npm run dev
```

> `localhost` o'rniga `127.0.0.1` ishlatish tavsiya etiladi: agar shu
> portda IPv6 orqali boshqa servis (masalan Docker) tursa, Node ba'zan
> `localhost`ni IPv6 (`::1`)ga hal qilib, noto'g'ri servisga ulanib qolishi
> mumkin.

## Admin panel (`app/admin/`)

- `app/admin/login` — dev-only kirish (`telegram_id` bilan backend'ning
  `/auth/dev-login`iga so'rov yuboradi; faqat `admin`/`content_editor`
  rolidagi akkauntlarga ruxsat beradi). Production'da Telegram orqali
  autentifikatsiyaga almashtiriladi.
- `app/admin/layout.tsx` — JWT'ni `localStorage`da saqlaydi
  (`lib/adminApi.ts`), tokensiz foydalanuvchini `/admin/login`ga
  yo'naltiradi, sidebar navigatsiyasi.
- `app/admin/page.tsx` — bosh sahifa statistikasi.
- `app/admin/tests/` — test yaratish/ro'yxat; `[id]/page.tsx` — modul va
  savol qo'shish, draft→review→published, nusxa olish.
- `app/admin/questions/` — savollar banki qidirish/filtr + statistika.
- `app/admin/imports/` — `.docx` yuklash (test+modul tanlab); `[id]/page.tsx`
  — review ekrani: asl matn chapda, tahrirlanadigan struktura o'ngda,
  flagged savollar sariq fon bilan birinchi, har birida
  Saqlash/Rad etish, pastda "Hammasini tasdiqlash".
- `app/admin/settings/` — adaptiv bo'sag'alar va AI model nomi.

Bularning barchasi `lib/adminApi.ts` orqali backend admin API'siga
(`/api/v1/admin/...`) murojaat qiladi — tafsilotlar uchun
`../backend/README.md`dagi "Admin API" jadvaliga qarang.

## Keyingi qadamlar (texnik topshiriqdan)

- `app/(exam)/` — test ekrani: yuqori panel (taymer, asboblar), ish maydoni
  (matn/savol), pastki panel (navigator). Ko'p holat klient tomonda, lekin
  taymer va javoblar har doim serverdan tekshiriladi (`attempts`/
  `module-sessions` API'si backend'da tayyor).
- Telegram mini app integratsiyasi: `expand()`, `enableClosingConfirmation()`,
  `disableVerticalSwipes()`, `BackButton`.
- Admin login'ni Telegram orqali autentifikatsiyaga almashtirish (hozirgi
  `/admin/login` faqat dev uchun).
- `.env.local` da `NEXT_PUBLIC_API_BASE` va `BACKEND_URL`ni sozlang
  (`.env.example`ga qarang).
