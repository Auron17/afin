#!/bin/sh
# Bitta o'zgarishni telefon ilovalariga (OTA: iPhone va Android APK) va Mini App'ga birga chiqaradi: sh chiqarish.sh "nima o'zgardi"
# Yangi native modul yoki app.json sozlamasi OTA bilan bormaydi, unga TestFlight build kerak.
set -e
message=${1:?nima oʻzgarganini yozing}
root=$(cd "$(dirname "$0")" && pwd)
cd "$root/afin"
npm run typecheck
npm test
# Avval Mini App: Telegram serveri rad etsa, telefon yangilanishi ham chiqmaydi
sh "$root/afin-bot/build.sh"
(cd "$root/afin-bot" && npx tgcloud push)
EAS_NO_VCS=1 npx --yes eas-cli@latest update --channel production --environment production --platform all --message "$message" --non-interactive
rm -rf dist
