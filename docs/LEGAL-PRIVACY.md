# Maxfiylik va huquqiy qoralama (Phase E)

> **Bu yuridik maslahat emas.** Qoralama va tekshiruv ro'yxati. Maxfiylik siyosati, foydalanish shartlari va
> voyaga yetmaganlar roziligi matnlarini O'zbekiston qonunchiligini biladigan **yurist ko'rib chiqishi shart**.
> Quyidagi qonuniy havolalar menga ma'lum bo'lgan umumiy tushunchalar; ularni yurist tasdiqlashi kerak.

## 1. InMotion qanday shaxsiy ma'lumot yig'adi (kodga ko'ra)
| Toifa | Ma'lumot | Qayerda |
|---|---|---|
| Hisob | ism, email, telefon (ixtiyoriy), til, Telegram id/chat id, Google id | `users` |
| O'qish | urinishlar, javoblar, ballar, vaqt, leaderboard (ism qisqartirilgan: `public_name`) | `attempts`, `center_attempts` |
| Markaz | a'zolik, guruh, rol, topshiriqlar, natijalar, e'lonlar | `education_*`, `center_*` |
| **Ota-ona** | bog'lanish (guardian↔bola), munosabat, tasdiqlash holati, bildirishnoma sozlamalari, Telegram yetkazish navbati | `guardian_*` |
| To'lov | to'lov yozuvlari (kartani InMotion saqlamaydi, Payme/Click qayta ishlaydi) | `payments` |
| Audit | admin harakatlari | `audit_logs` |
| Texnik | refresh-token **hash**i, IP (rate limit, xotirada) | `sessions` |

Uchinchi tomonlarga oqim: Google (kirish), Telegram (kirish + bildirishnoma), Gemini (AI import/tushuntirish: **savol matni**, o'quvchi javoblari emas — buni tasdiqlang), Payme/Click.

## 2. Voyaga yetmaganlar (asosiy xavf)
O'quvchilarning katta qismi 18 yoshdan kichik bo'lishi mumkin. Hozirgi holat:

| Talab | Holat |
|---|---|
| Ota-ona/vasiy roziligi yoki xabardorligi | **Qisman**: ota-ona bog'lanishi ikki tomonlama tasdiqlanadi (bola kodi yoki markaz taklifi) — bu rozilik **yozuvi** emas, rozilik shakli yurist qaroriga bog'liq |
| Yosh/tug'ilgan sana yig'ilishi | **Yo'q** — tizim kim voyaga yetmaganini bilmaydi |
| Ota-onaga natijalarni ko'rsatish | Faqat tasdiqlangan bog'lanishda, faqat **markaz e'lon qilgan** natijalar, faqat shu markaz doirasida |
| Telegram orqali ota-onaga ballar | Faqat ota-ona o'zi yoqsa (`include_scores`); e'lon matni hech qachon Telegram'ga yuborilmaydi |
| Bolaga oldindan ogohlantirish | Bog'lanish so'rovi bolada bildirishnoma + ota-ona ismi bilan ko'rinadi |

Qaror kerak: yosh chegarasi (masalan 14/16/18) va ostida kim rozilik beradi; markaz bolaning ma'lumotini ota-onaga berishga huquqli ekanini shartnomada (markaz ↔ InMotion) qanday belgilash.

## 3. Yurist aniqlashi kerak bo'lgan masalalar
1. **Shaxsiy ma'lumotlar to'g'risidagi qonun** (O'zbekiston, 2019-yil, ZRU-547) talablari: rozilik, maqsad, saqlash muddati, subyekt huquqlari.
2. **Ma'lumotlarni mahalliylashtirish**: O'zbekiston fuqarolari ma'lumotlari O'zbekiston hududidagi serverlarda saqlanishi va bazani tegishli organda ro'yxatdan o'tkazish talabi bor deb tushunaman. Hosting joyini (hozir "haqiqiy domen/server" hali tanlanmagan) shunga qarab tanlang; chet eldagi Neon/AWS va h.k. mos kelmasligi mumkin.
3. **Chegaralararo uzatish**: Google, Telegram, Gemini serverlari chet elda — roziliklarda ko'rsatilishi kerak.
4. InMotion ↔ ta'lim markazi: kim "operator", kim "ishlovchi" — shartnoma (B2B shartlar).
5. To'lov: oferta, qaytarish siyosati, Payme/Click talablari (ular ko'pincha ommaviy oferta va aloqa ma'lumotini talab qiladi).
6. Saqlash muddati va o'chirish tartibi.

## 4. Mahsulotdagi bo'shliqlar (yurist qaroridan keyin quriladi)
| Bo'shliq | Hozir | Taklif |
|---|---|---|
| Hisobni o'chirish / ma'lumotni yuklab olish | **Qilingan** (kodda): `GET /users/me/export`, `DELETE /users/me` (qator anonimlashtiriladi; kirish usullari, bildirishnomalar, ota-ona bog'lanishlari, markaz a'zoliklari o'chadi; to'lov yozuvlari va auditdagi yozuvlar qoladi). UI: Sozlamalar sahifasi | Qaysi ma'lumot qancha saqlanishini yurist belgilaydi; faol markaz egasi va adminlar o'zini o'chira olmaydi (409) |
| Maxfiylik siyosati / shartlar sahifalari | Frontend'da **yo'q** | `/privacy`, `/terms` (uz/en/ru) + ro'yxatdan o'tishda rozilik belgisi + rozilik vaqti/versiyasi saqlanadi |
| Rozilik yozuvi | Faqat Telegram nusxasi uchun bayroq (`users`) | `consents` jadvali: kim, nima, qaysi matn versiyasi, qachon |
| Saqlash muddati | Belgilanmagan; Telegram navbati 24 soatdan keyin eskirgan yozuvni tashlaydi, qolgani doimiy | Siyosat: faol bo'lmagan hisob N oydan keyin, o'chirilgan markaz natijalari N yildan keyin |
| Markaz bloklanganda/o'chirilganda ma'lumot taqdiri | Bloklanadi, o'chirilmaydi | Eksport + o'chirish jarayoni |
| Ma'lumotga kirish jurnali | Faqat admin harakatlari auditda | Ota-ona ko'rishlari / markaz eksportlarini ham yozish |

Bularni **men yurist matnisiz qurmayman**: noto'g'ri rozilik matni yo'qligidan yomonroq.

## 5. Ichki qoidalar (hozir bajariladi)
- Ota-ona faqat o'z tasdiqlangan farzandini ko'radi (`test_guardians.py` bilan tekshirilgan); bog'lanishni ikki tomon ham tugatishi mumkin.
- Sirlar kodda yo'q (`.env`), prod'da zaif `JWT_SECRET` bilan ishga tushmaydi.
- Zaxira nusxalar (`backend/backups/`, `scripts/backup.sh`) shaxsiy ma'lumot saqlaydi: shifrlangan va cheklangan joyda saqlang; `backups/` git'da emas ekanini tekshiring.
- Dev bazadagi test foydalanuvchilar ("Dev User") haqiqiy ma'lumot emas; hech qachon prod'ga ko'chirmang.
