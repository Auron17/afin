#!/bin/sh
# Bitta o'zgarishni telefon ilovasiga (OTA) va Mini App'ga birga chiqaradi: sh chiqarish.sh "nima o'zgardi"
# Yangi native modul yoki app.json sozlamasi OTA bilan bormaydi, unga TestFlight build kerak.
set -e
message=${1:?nima oʻzgarganini yozing}
root=$(cd "$(dirname "$0")" && pwd)
cd "$root/afin"
npm run typecheck
npm test
# Avval ikkalasi ham yig'iladi, shunda biri chiqib, ikkinchisi qolib ketmaydi
sh "$root/afin-bot/build.sh"
EAS_NO_VCS=1 npx --yes eas-cli@latest update --channel production --environment production --platform ios --message "$message" --non-interactive
rm -rf dist
cd "$root/afin-bot"
npx tgcloud push
