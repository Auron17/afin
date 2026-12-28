# Afin: AI uchun qoidalar

Shaxsiy moliya ilovasi: iOS va Android. React Native (Expo SDK 58), TypeScript. Ilova internetsiz ham to'liq ishlaydi. Xohlagan odam Telegram hisobini ulaydi, shunda yozuvlar Mini App (@afinhamyonbot) bilan Telegram Serverless orqali tenglashadi (egasi 2026-12-27 da tanlagan). Ilova matni o'zbekcha, lotin yozuvida (`ʻ` va `ʼ` belgilari bilan).

Reja va dizayn havolalari `AGENTS.local.md` da (repo'ga kirmaydi). Dizayn iOS uslubida.

Ilova nomi faqat `app.json` dagi `expo.name` da turadi, do'konga chiqarishdan oldin o'zgarishi mumkin. Belgi: `/mnt/project-files/dizayn/afin-logo/`.

## Buyruqlar
- `npm install`, keyin `npx expo start`: telefondagi Expo Go bilan QR kod orqali ochiladi
- `npm test`: hisob sinovlari. `npm run typecheck`: tiplar
- `sh preview/build.sh <papka>`: brauzerdagi sinov sahifasi
- `sh ../chiqarish.sh "nima o'zgardi"`: telefon ilovasi (OTA) va Mini App'ga birga chiqarish. Egasining qoidasi (2026-12-27): ikkalasi doim bir xil bo'lsin, bittasiga alohida chiqarilmaydi
- `EAS_NO_VCS=1 npx eas-cli build -p android --profile apk`: tanishlarga tarqatiladigan APK (Expo'da yig'iladi, imzo kaliti ham Expo'da turadi). JS o'zgarishlari o'rnatilgan APK'ga ham OTA bilan boradi

## Papkalar
- `src/domain`: hisob-kitob. Tarmoq, baza va React'siz sof funksiyalar. Har bir formula sinovli
- `src/db`: baza. `open.ts` telefon uchun (SQLCipher, kalit Keychain yoki Keystore'da), `open.web.ts` faqat brauzer sinovi uchun
- `src/services`: SQL va biznes qoidalar. Yozish faqat `write()` orqali
- `src/hooks`: ekranlar ma'lumotni faqat shu yerdan oladi
- `src/ui`: umumiy qismlar. Shisha faqat `glass.tsx` orqali: iOS 26+ da haqiqiy Liquid Glass, `glass.web.tsx` brauzerdagi taqlidi. Shisha ustiga `opacity` qo'yilmaydi. `src/screens`: ekranlar. `src/navigation`: yo'llar
- `modules/afin-speech`: ovozdan matnga (TinyASR, qurilmaning o'zida). iOS: `ios/`, dvigatel va model `ios/build-tinyasr.sh` bilan olinadi. Mini App: `web/`, WASM va modelni `afin-bot/build.sh` oladi. Uchalasining qoidalari bir xil bo'lsin. Android: `android/`, dvigatel `android/build-tinyasr.sh` bilan olinadi (Expo'da yig'ishdan oldin bir marta), model iPhone'niki bilan bitta fayl. Expo Go'da modul `null`, mikrofon tugmasi ko'rinmaydi
- `src/domain/speech.ts`: aytilgan gapni summa, tur, odam, hamyon va sanaga ajratadi. `parseSpeechAll` bitta gapdagi bir nechta yozuvni bo'ladi, ishonchli bo'linmasa bitta yozuv qaytaradi. Ovoz faqat formani to'ldiradi, saqlashni odam bosadi
- Yangi yozuvda o'ng pastdagi tugma vaziyatga qarab almashadi (+ → mikrofon → Tayyor → saqlash), bosh barmoq surilmasligi uchun. Asosiy amal tepaga qo'yilmaydi (egasi 2026-12-28 da tanlagan)
- `src/domain/category-guess.ts`: izohdan toifani topadi: avval odamning oldingi yozuvlari, keyin toifa nomi, oxirida tayyor lug'at. Alohida o'rganish jadvali yo'q
- `src/sync`: Telegram hisobi va tenglashtirish. Mini App ham shu kodning brauzer versiyasi (`index.web.tsx`), server va bot `../afin-bot` da. Yozuvlar qurilmada shifrlanadi (`cipher.ts`), kalit Mini App'da Telegram CloudStorage'dan olinadi (`session.web.ts`), telefonga ulash kodi bilan o'tadi. Kalit hech qachon serverga yuborilmaydi va logga yozilmaydi. Server qoidalari `afin-bot/tgcloud/endpoints/box.js` da. `erase.js` odamning serverdagi hamma yozuvini o'chiradi: shundan keyin hamma qurilma to'xtaydi, qayta yoqilsa yangi kalit yaratiladi. `rows` jadvali bo'sh, ishlatilmaydi
- `src/preview`: namuna yozuvlar. Telefon ilovasiga kirmaydi

## Hisob qoidalari (buzilmaydi)
1. Qarz berish xarajat emas, qarz yoki kredit olish daromad emas.
2. Kredit to'lovining faqat foizi va jarimasi xarajat, asosiy qismi majburiyatni kamaytiradi.
3. Sof holat = hamyonlar + menga qarzlar − mening qarzlarim − kredit qoldig'i.
4. Komissiya summaning ustiga yechiladi va "Komissiya" xarajati bo'ladi (qarz va o'tkazmada ham). Keshbek kirim emas, o'sha xarajatni kamaytiradi.
5. Pul butun son: tiyin yoki sent. Kasr son saqlanmaydi.
6. So'm va dollar qo'shilmaydi, alohida ko'rsatiladi: ilovada kurs yo'q.
7. Hamma jadvalda UUID, `created_at`, `updated_at`, `deleted_at` bor. Yozuv qurilmadagi bazadan o'chirilmaydi, `deleted_at` qo'yiladi. Serverdagi nusxani esa odam butunlay o'chira oladi (`erase.js`).
8. Tenglashadigan jadvaldagi har o'zgarish `updated_at` ni yangilaydi, aks holda ikkinchi qurilmaga bormaydi.
9. Pul, qarz, kredit yoki hamyonni o'zgartiradigan yoki o'chiradigan har funksiya `change-service.ts` ga yozadi (Profil → O'zgarishlar tarixi). Tarix o'chirilmaydi.
10. O'chirilgan toifa faqat tanlovdan olinadi: eski yozuvlari tarix va hisobotda o'z nomi bilan qoladi (`listCategories` uni ham qaytaradi, tanlash uchun `isPickable`).
11. Baza o'zgarsa, `schema.ts` ga yangi migratsiya qo'shiladi, eskisi tahrirlanmaydi.

Rejadagi jadval nomlari: hamyon = wallets, yozuv = entries, toifa = categories, odam = people, qarz = debts, kredit = loans, kredit_tolov = loan_payments, xulosa = findings. `lugat` jadvali kerak bo'lmadi: ilova yozuvlarning o'zidan o'rganadi.

## Kod qoidalari
- `any` yo'q. Faqat funksional komponentlar, props uchun interface
- Komponent ichida SQL yoki service'ga to'g'ridan-to'g'ri o'qish yo'q: o'qish `useQuery`, yozish `useAction`
- Har ekranda yuklanish, xato, bo'sh va tayyor holat bor
- `console.log` yo'q, ishlatilmagan import yo'q
- Rang va o'lchamlar `src/ui/theme.ts` dan
- So'ralmagan imkoniyat qo'shilmaydi. Arxitektura qarorlarini loyiha egasi qabul qiladi

## Egasi hali hal qilmagan
- Odamning Telegram CloudStorage'i o'chsa va telefoni ham ulanmagan bo'lsa, serverdagi yozuvlarni hech kim ocha olmaydi. Zaxira kalit yo'q
- Telegram kirish belgisining muddati yozilmagan. Eskirsa, telefon qayta ulanadi
- TinyASR muallifidan App Store uchun yozma ruxsat so'rash. Kod ochiq (GPL-3.0-or-later, egasi 2026-12-27 da tanlagan), lekin App Store shartlari GPL bilan zid bo'lishi mumkin
- Dizayndagi “Eslatma qoʻyish” tugmasi va ovozli birinchi ochilish ekrani hali qilinmagan
- Ovoz sinovda (2026-12-27 dan): haqiqiy aytilgan summalarda aniqligi yetishini egasi tekshiradi. Ovoz modeli GPL-3.0, shuning uchun tarqatilgan har versiyaning kodi repo'da bo'lishi shart
