# To'lovlar: Payme va Click

Obuna to'g'ridan-to'g'ri sotib olinadi: tarif tanlanadi, Payme yoki Click orqali
to'lanadi, to'lov tasdiqlangach obuna **30 kunga** faollashadi (qayta to'lansa
muddat ustiga qo'shiladi). Narx har doim bazadagi `subscription_plans.price_per_month`
dan olinadi, mijozdan emas.

## Ulanish (provayder kabinetida)

| Provayder | Endpoint (biz tomonda) | Kabinetga yoziladigan |
|-----------|------------------------|------------------------|
| Payme     | `POST https://<domen>/api/v1/payments/payme` | Merchant API URL; kassa kaliti = `PAYME_KEY` |
| Click     | `POST https://<domen>/api/v1/payments/click/prepare` va `/click/complete` | Prepare va Complete URL; Secret key = `CLICK_SECRET_KEY` |

`.env` ga yozing (qiymatlarni hech qachon repoga qo'shmang): `PAYME_MERCHANT_ID`,
`PAYME_KEY`, `PAYME_TEST_KEY`, `PAYME_TEST_MODE`, `CLICK_SERVICE_ID`,
`CLICK_MERCHANT_ID`, `CLICK_SECRET_KEY`. Bo'sh qoldirilgan usul `/app/premium`
sahifasida ko'rinmaydi, `POST /payments/checkout` esa 503 qaytaradi.

Test: `PAYME_TEST_MODE=true` bo'lsa `PAYME_TEST_KEY` va `test.paycom.uz` ishlatiladi.
Webhook'lar HTTPS bo'lishi shart (nginx `/api` ni API'ga uzatadi).

## Oqim
1. `POST /api/v1/payments/checkout {plan_slug, provider}` buyurtma (`payments`) yaratadi va provayder URL'ini qaytaradi.
2. Foydalanuvchi to'laydi; provayder bizning webhook'ni chaqiradi (Payme: JSON-RPC, Click: Prepare/Complete, MD5 imzo).
3. `PerformTransaction` / Click `complete` obunani **bir marta** faollashtiradi (shartli `UPDATE ... WHERE state=1`), takroriy so'rovlar hech narsani o'zgartirmaydi.
4. Provayder foydalanuvchini `/app/payments?payment=<id>` ga qaytaradi; sahifa holatni so'rab turadi.

Payme `CancelTransaction` to'lovdan keyin kelsa pul qaytarilgan hisoblanadi: shu to'lovning kunlari obunadan ayriladi.

## Majburiy tekshiruvlar
- Payme: `Authorization: Basic base64("Paycom:<kalit>")`; kalit bo'sh bo'lsa hech kim kira olmaydi.
- Click: `sign_string` = MD5, `service_id` va summa mos kelishi shart.
- Summa: Payme tiyinda (so'm x 100), Click so'mda; mos kelmasa rad etiladi.
- Pullik testni (`price_type=paid`) boshlash uchun faol obuna kerak (server tomonda, 402).

## Provayder moderatsiyasidan oldin
Payme va Click o'z sinov skriptlarini ishga tushiradi (Payme "sandbox" sinovi, Click test
to'lovlari). Haqiqiy kalitlar bilan kabinetdagi sinovdan o'tkazing: bu repodagi testlar
protokolni simulyatsiya qiladi, provayderning o'zi bilan sinalmagan.
