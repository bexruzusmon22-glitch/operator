# Uzum Karta Test — Telegram mini app

Operatorlar uchun mo’ljallangan 15 ta oson savolga javob berishadi (mijoz bilan muloqot, Uzum karta xizmati, xavfsizlik). Har bir **to’g’ri** javob uchun **50 000 so’m** balansga tushadi.
Pulni yechish uchun **Uzum karta ochilgan** bo’lishi va **3 ta do’st** taklif qilingan bo’lishi kerak.
Bot, mini app va admin panel bitta loyihada. Tashqi kutubxonalar yo’q (`npm install` shart emas), Node.js 20+ yetarli.

## Imkoniyatlar

- **Test**: 15 ta savol, har biri 3 ta variant. To’g’ri topsa — yashil oyna: «+50 000 so’m, jami hisobingiz …», keyin avtomatik keyingi savol. Xato bo’lsa, savol oxirida qayta chiqadi (javob ko’rsatilmaydi).
- **Balans**: joriy balans, tranzaksiyalar tarixi.
- **Pul yechish**: avval **majburiy obuna** tekshiriladi → **3 ta do’st** taklifi → **Uzum karta** raqami (16 ta raqam) va «Uzum kartam ochilgan» tasdig’i → so’rov adminga boradi.
- **Takliflarim**: shaxsiy havola, «Do’stlarni taklif qilish» tugmasi, taklif qilinganlar ro’yxati. Do’st havola orqali kirsa, taklif qilganga **10 000 so’m** tushadi va bot xabar yuboradi.
- **Reyting**: haftalik / oylik / umumiy.
- **So’nggi to’lovlar lentasi**: mini app ekranida harakatlanuvchi yozuv. Unda faqat ism (birinchi so’z) ko’rinadi, karta raqami to’liq ko’rinmaydi.
- **Admin panel** (mini app ichida yoki botda `/admin`): statistika; sozlamalar (mukofot, referal, minimal yechish); kanallar; savollar (qo’shish, tahrirlash, o’chirish); pul yechish so’rovlari; **To’lovlar jurnali** (kimga qancha pul tashlangani — qo’lda kiritiladi); reklama; vazifalar; eslatmalar.

## Railway’ga joylash

1. **GitHub**: shu papkadagi barcha fayllarni yangi repozitoriyga yuklang.
2. **Railway** → New Project → Deploy from GitHub repo → repozitoriyni tanlang.
3. **Variables** bo’limiga kiriting:
   - `BOT_TOKEN` — @BotFather bergan token
   - `ADMIN_ID` — o’zingizning Telegram ID raqamingiz (bir nechta bo’lsa vergul bilan: `111,222`)
4. **Volume**: servis ustida o’ng tugma → Attach Volume → Mount path: `/data`.
   Barcha ma’lumotlar (`db.json`, savol rasmlari) shu yerda saqlanadi va qayta deploy qilinganda o’chmaydi.
5. **Domen**: Settings → Networking → **Generate Domain**. Port so’ralsa, Railway bergan `PORT` ishlatiladi (odatda 8080).
6. Domen yaratilgach servisni **Redeploy** qiling — bot mini app manzilini o’zi oladi va menyu tugmasini o’zi o’rnatadi.

`WEBAPP_URL` va `DATA_DIR` ni yozish shart emas: Railway’ning `RAILWAY_PUBLIC_DOMAIN` va `RAILWAY_VOLUME_MOUNT_PATH` o’zgaruvchilari avtomatik ishlatiladi. Boshqa hostingda ularni qo’lda kiriting (`.env.example` ga qarang).

> **Muhim:** servis **1 nusxada** (1 replica) ishlashi kerak. Bitta token bilan ikkita nusxa ishlasa, Telegram yangilanishlarni bermaydi.
>
> **Muhim:** bu loyihani **yangi Volume** bilan ishga tushiring. Eski (boshqa mavzudagi) `db.json` bo’lsa, eski savollar qolib ketadi.

ID raqamingizni bilmasangiz: botga `/id` yozing.

## Sozlamalar (boshlang’ich qiymatlar)

Hammasini admin paneldagi «Sozlamalar» bo’limidan o’zgartirish mumkin.

| Sozlama | Standart qiymat |
|---|---|
| To’g’ri javob mukofoti (min – max) | 50 000 – 50 000 so’m (har bir javobga aniq 50 000) |
| Referal bonusi (bitta do’st uchun) | 10 000 so’m |
| Pul yechish uchun kerakli do’stlar | 3 ta |
| Minimal yechish summasi | 50 000 so’m |

Hisob: 15 ta savolning hammasiga to’g’ri javob bersa, foydalanuvchi **750 000 so’m** oladi (har bir savol faqat bir marta pul beradi).

## Pul yechish qanday ishlaydi

1. Foydalanuvchi majburiy kanallarga obuna bo’ladi va 3 ta do’st taklif qiladi.
2. Summa va **16 xonali Uzum karta raqami**ni kiritadi, «Uzum kartam ochilgan» belgisini qo’yadi.
3. Adminga tugmali xabar keladi: karta raqami Uzum kartaga tegishli ekanini o’zingiz tekshiring.
4. «To’landi» — pulni Uzum kartaga o’zingiz o’tkazganingizdan keyin bosing. «Rad etish» — pul foydalanuvchi balansiga qaytadi.
5. Bot pulni o’zi o’tkazmaydi. Har bir o’tkazmadan keyin **To’lovlar jurnali**ga yozib boring — shunda lentada ko’rinadi.

Eslatma: bot karta raqamining Uzum kartaga tegishli ekanini avtomatik tekshirmaydi (raqamdan aniqlash ishonchli emas). Shuning uchun tasdiqlashni admin o’zi bajaradi.

## Admin panel

Botga `/admin` yozing yoki mini app → Hisobim → **Admin** tugmasi.

### Majburiy obuna kanallari

| Tur | Nima kiritiladi | Qanday tekshiriladi |
|---|---|---|
| **Ommaviy** | `@kanal_nomi` | Haqiqiy obuna tekshiriladi. Bot kanalda **admin** bo’lishi shart. |
| **Zayavka** | Kanal ID (`-100…`) + zayavka havolasi | Foydalanuvchi qo’shilish so’rovini yuborsa, bajarilgan hisoblanadi. Bot kanalda **admin** bo’lishi shart. |
| **Oddiy havola** | Nom + istalgan havola | Tekshirilmaydi; havola ochilsa, bajarilgan hisoblanadi. |

Kanal ID raqamini bilish uchun botni kanalga admin qiling — bot sizga ID raqamini o’zi yuboradi.

### Savollar

Savol qo’shish, tahrirlash va o’chirish mumkin. Rasm ixtiyoriy. Har bir savolda 3 ta javob va bitta to’g’risi bo’lishi kerak.
Boshlang’ich 15 ta savol operatorlar uchun (Uzum karta xizmati, mijoz bilan ishlash, xavfsizlik). Savollarni e’lon qilishdan oldin Uzum’ning rasmiy ma’lumotlari bilan solishtiring — kartaning shartlari o’zgarishi mumkin.

## Lokal ishga tushirish va sinov

```bash
BOT_TOKEN=... ADMIN_ID=... WEBAPP_URL=https://... node src/index.js
npm test   # soxta Telegram serveri bilan 59 ta avtomatik sinov (token kerak emas)
```

## Tuzilishi

```
src/index.js     — ishga tushirish
src/config.js    — o’zgaruvchilar (BOT_TOKEN, ADMIN_ID, ...)
src/db.js        — JSON baza (Volume ichida)
src/telegram.js  — Bot API va initData imzosini tekshirish
src/logic.js     — test, referal, obuna, pul yechish
src/bot.js       — bot buyruqlari va xabarlar
src/http.js      — mini app serveri va API
src/seed.js      — boshlang’ich 15 ta operator savoli
public/          — mini app (index.html, app.css, app.js)
```

## Eslatmalar

- Har bir savol uchun har bir foydalanuvchiga bir marta pul beriladi.
- Referal bonusi faqat botga **birinchi marta** kirgan foydalanuvchi uchun beriladi.
- «Uzum Karta Test» nomi va Uzum’dan foydalanish uchun Uzum tomonidan ruxsat (hamkorlik shartnomasi) bo’lishi kerak.
- Taklif orqali pul berish va reklama uchun to’lovlar mahalliy qonun va reklama qoidalariga muvofiq bo’lishi kerak.
