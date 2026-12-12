# InMotion — frontend

Next.js (App Router, TypeScript, Tailwind) — B2C landing page, talaba
kabineti, **to'liq SAT test ekrani**, natija sahifasi, Telegram mini app va
admin panel. Texnik topshiriq: `../SAT test ekrani — texnik topshiriq.docx`.

## Sahifalar

| Yo'l | Nima |
|---|---|
| `/` | B2C landing: hero, imkoniyatlar, qanday ishlaydi, narxlar, FAQ, CTA |
| `/app` | Talaba kabineti: mocklar, tugallanmagan urinish, natijalar |
| `/app/login` | Telegram mini app ichida avtomatik, brauzerda dev kirish |
| `/exam/[attemptId]` | Test ekrani — yo'riqnoma, savollar, Check your work, tanaffus |
| `/result/[attemptId]` | Ball, pacing coach, savollar tahlili + tushuntirishlar |
| `/admin/*` | Admin panel (alohida bo'lim, pastga qarang) |

## Test ekrani (`app/exam/[attemptId]`, `components/exam/`)

Texnik topshiriqdagi 9 ta asbobning hammasi ishlaydi:

| # | Asbob | Qayerda |
|---|---|---|
| 1 | Taymer (yashirish, 5 daqiqada majburan ko'rinadi) | `components/exam/Timer.tsx` |
| 2 | Mark for Review | `QuestionPane.tsx` |
| 3 | Option Eliminator (+ Undo) | `QuestionPane.tsx` |
| 4 | Savollar menyusi (joriy/javobsiz/belgilangan) | `QuestionNavigator.tsx` |
| 5 | Highlights & Notes (faqat R&W) | `PassagePane.tsx` |
| 6 | Grafik kalkulyator (faqat Math) | `tools/GraphingCalculator.tsx` |
| 7 | Reference varag'i (o'z SVG chizmalarimiz) | `tools/ReferenceSheet.tsx` |
| 8 | Line Reader (sudraladigan oyna) | `tools/LineReader.tsx` |
| 9 | Shrift o'lchami 3 bosqich + pinch-zoom o'chirilmagan | `TopBar.tsx` |

### Grafik kalkulyator

Texnik topshiriq Desmos'ni nomlaydi, lekin uning API'si hamkorlik
litsenziyasini talab qiladi ("Desmos API orqali faqat hamkorlar uchun
beriladi"), shuning uchun bu — o'sha ishni bajaradigan o'z
implementatsiyamiz:

- **Ifodalar ro'yxati** — Desmos'dagidek: har qatorga bitta ifoda, rang
  avtomatik, oxirida doim bo'sh qator turadi, `✕` bilan o'chiriladi.
- **Qo'llab-quvvatlanadigan shakllar**: `y = x^2 - 3`, `f(x) = 2x + 1`,
  yalang'och ifoda (`x^2`), `x = 4` (vertikal chiziq), `y > 2x - 1`
  (soyalangan tengsizlik, qat'iy tengsizlikda chegara punktir),
  `(3, -2)` (nuqta), `a = 5` (slider parametri).
- **Sliderlar** — ifodada erkin o'zgaruvchi bo'lsa (`y = a*x`) avtomatik
  slider chiqadi va grafik jonli o'zgaradi.
- **Pan / zoom** — sudrash, g'ildirak, pinch, `+` / `−` va `⌂` (boshlang'ich
  ko'rinish). To'r qadami ko'rinishga qarab moslashadi.
- **Trace** — kursor ostidagi egri chiziqda nuqta va `(x, y)` qiymati.
- **Jadval** — tanlangan funksiya uchun x/y qiymatlari (boshlanish va qadam
  sozlanadi).
- **Klaviatura** + alohida "Hisoblash" maydoni oddiy arifmetika uchun.

Dvigatel `lib/graphing/` da: `engine.ts` (ifoda tahlili, erkin
o'zgaruvchilarni aniqlash), `viewport.ts` (koordinata almashtirishlari,
"chiroyli" to'r qadami), `render.ts` (canvas chizish, asimptotalarda
uzilish). Desmos litsenziyasi olinsa, faqat shu komponent almashtiriladi —
test ekranining qolgan qismi unga bog'liq emas.

### Formulalar va rasmlar

`components/MathText.tsx` savol matnini render qiladi: `$...$` — ichki
formula, `$$...$$` — alohida qatordagi blok formula (KaTeX orqali),
`[IMG_n]` — savolga biriktirilgan rasm. Noto'g'ri LaTeX **savolni
bo'shatib qo'ymaydi** — xom matn qizil rangda ko'rinadi, ya'ni muharrir
xatoni darhol sezadi, talaba esa bo'sh savol ko'rmaydi.

Savol matni, variantlar, natija sahifasidagi tahlil va tushuntirishlar —
hammasi shu komponent orqali o'tadi. R&W matn panelida rasmlar matn
**ostida** chiqariladi: highlight belgilash belgi-ofsetlariga bog'liq,
rasmni matn orasiga qo'yish ularni buzib yuborardi.

Boshqa muhim xatti-harakatlar:

- **Taymer serverdan**: `lib/useServerTimer.ts` qolgan vaqtni
  `deadline − server_now` dan hisoblaydi va har 30 soniyada `/api/v1/time`
  bilan sinxronlaydi — qurilma soatini o'zgartirish yordam bermaydi.
- **Autosave**: `lib/useExam.ts` har javob/belgi/chiziqni darhol serverga
  yuboradi; aloqa uzilsa navbatga oladi va 10 soniyada qayta urinadi
  (yuqorida sariq banner chiqadi). Bitta savol uchun bir vaqtda faqat
  bitta yozuv ketadi — tez bosishlar birlashtiriladi.
- **Vaqt hisobi**: har savolda sarflangan vaqt o'lchanadi, ilova fonga
  o'tganda to'xtaydi (`visibilitychange`), natija sahifasidagi pacing
  tahlili shunga asoslanadi.
- **Vaqt tugashi**: taymer nolga yetganda modul qayerda bo'lsangiz ham
  avtomatik topshiriladi.
- **Telefon**: matn/savol tablari, 44px+ tugmalar, asboblar `⋯` menyusida,
  kalkulyator va Reference to'liq ekranda.
- **Telegram mini app**: `lib/telegram.ts` — `expand()`, test davomida
  `enableClosingConfirmation()` + `disableVerticalSwipes()`, BackButton
  chiqishni tasdiqlash oynasiga bog'langan.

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

> **`npm run dev` ishlab turganda `npm run build` qilmang.** Ikkalasi bitta
> `.next/` papkasini ishlatadi: production build dev serverning chunk
> fayllarini qayta yozib yuboradi va sahifa `Cannot find module './819.js'`
> xatosi bilan yiqiladi. Tuzatish: dev serverni to'xtatib,
> `rm -rf .next` qiling va qaytadan ishga tushiring.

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

- Desmos kalkulyatori (hamkorlik arizasi javobi kelganda) — hozir o'z
  grafik kalkulyatorimiz ishlayapti (yuqoriga qarang). Almashtirish uchun
  faqat `tools/GraphingCalculator.tsx` ni Desmos API bilan qayta yozish
  kifoya.
- Admin login'ni Telegram orqali autentifikatsiyaga almashtirish (hozirgi
  `/admin/login` faqat dev uchun). Talaba tomoni mini app ichida allaqachon
  Telegram orqali kiradi.
- Ustoz paneli (guruh natijalari, reyting).
- To'lov sahifasi (chek yuklash) va narx tarifi — landing'da "tez orada".
- `.env.local` da `NEXT_PUBLIC_API_BASE` va `BACKEND_URL`ni sozlang
  (`.env.example`ga qarang).
