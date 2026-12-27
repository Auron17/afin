# Afin

Shaxsiy moliya ilovasi: xarajat, kirim, qarz va kredit bitta joyda. iPhone ilovasi va Telegram Mini App bir xil koddan yig'iladi, yozuvlari o'zaro tenglashadi. Bot: [@afinhamyonbot](https://t.me/afinhamyonbot)

*Personal finance app in Uzbek (React Native + Telegram Mini App) with on-device Uzbek voice input.*

- **Internetsiz ishlaydi.** Yozuvlar qurilmada, telefonda shifrlangan bazada (SQLCipher) turadi.
- **Ovoz bilan yozish.** "Kartadan gazga ellik ming so'm soldim" desangiz, summa, toifa va hamyon o'zi to'ladi. Nutq qurilmaning o'zida taniladi.
- **Tenglashtirish ixtiyoriy.** Telegram hisobi ulansa, yozuvlar qurilmada shifrlanib (AES-256-GCM), Telegram Serverless'dagi bazada ham saqlanadi. Kalit odamning Telegram CloudStorage'ida va telefonida turadi, serverga yuborilmaydi: bot egasi yozuvlarni o'qiy olmaydi, faqat ularning soni va o'zgargan vaqtini ko'radi. Serverdagi nusxani Profildan butunlay o'chirsa bo'ladi.

## Papkalar

| Papka | Nima |
|---|---|
| `afin/` | Ilova: Expo, React Native, TypeScript. Qoidalar `afin/AGENTS.md` da |
| `afin/modules/afin-speech/` | O'zbekcha nutqni matnga aylantirish: iOS moduli va brauzer versiyasi |
| `afin-bot/` | Bot, tenglashtirish serveri va Mini App sahifasi (Telegram Serverless) |

## Ishga tushirish

```bash
cd afin
npm install
npm test
npx expo start
```

Ovozli iPhone versiyasi uchun dvigatelni yig'ing (Rust va Xcode kerak):

```bash
afin/modules/afin-speech/ios/build-tinyasr.sh
```

O'z botingiz bilan Mini App: @BotFather'da Serverless'ni yoqing, `afin-bot/tgcloud/lib/messages.js` va `afin/src/sync/telegram.ts` dagi manzillarni o'zingiznikiga almashtiring.

```bash
cd afin-bot
npm install
npx tgcloud login
npm run deploy
npx tgcloud migrate
```

## Litsenziya

[GPL-3.0-or-later](LICENSE). Ilova quyidagilarni o'z ichiga oladi:

- [TinyASR](https://github.com/dkaraush/tinyasr) dvigateli va o'zbekcha modeli, GPL-3.0-or-later. O'zbekcha model [kotib.ai](https://kotib.ai/) bilan birga o'rgatilgan. Ishlatilgan aniq versiyasi `build-tinyasr.sh` va `afin-bot/build.sh` da yozilgan.
- [Silero VAD](https://github.com/snakers4/silero-vad), MIT.

"Afin" nomi va logotipi litsenziyaga kirmaydi.
