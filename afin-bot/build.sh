#!/bin/sh
# Afin'ning brauzer ko'rinishini Mini App uchun dist/ ga yig'adi.
set -e
root=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$root/../afin"
CI=1 npx expo export -p web --output-dir "$work"
rm -rf "$root/dist"
mkdir -p "$root/dist/assets"
cp -R "$root/web/bot" "$root/dist/bot"
cp "$root/web/ulash.html" "$root/web/maxfiylik.html" "$root/dist/"
# Ovoz: dvigatel va model (birinchi marta yuklab olinadi)
speech="$root/../afin/modules/afin-speech/web"
model=7a22af6ecb5b28aab96afb92be6b528b079a4d7d
engine=39021c5372df3d311c9968583c60331e03ab097b
for name in tinyasr.wasm tinyasr-relaxed.wasm; do
  [ -f "$speech/$name" ] || curl -fL "https://raw.githubusercontent.com/dkaraush/tinyasr/$engine/web/$name" -o "$speech/$name"
done
for name in uz.tzf.gz silero_vad.onnx.gz; do
  [ -f "$speech/$name" ] && continue
  curl -fL "https://huggingface.co/TelegramMessenger/TinyASR/resolve/$model/models/$name" -o "$speech/$name.part"
  mv "$speech/$name.part" "$speech/$name"
done
cp -R "$speech" "$root/dist/ovoz"
# Telegram serveri katta faylni bera olmaydi. Bo'laklar soni worker.js dagi FILES bilan bir xil bo'lsin
(cd "$root/dist/ovoz" && split -b 8m uz.tzf.gz uz.tzf.gz. && rm uz.tzf.gz && [ "$(echo uz.tzf.gz.*)" = 'uz.tzf.gz.aa uz.tzf.gz.ab uz.tzf.gz.ac uz.tzf.gz.ad uz.tzf.gz.ae' ])
cp "$work"/_expo/static/js/web/index-*.js "$root/dist/assets/"
name=$(basename "$root"/dist/assets/index-*.js)
sed "s/APP_JS/$name/" "$root/web/index.html" > "$root/dist/index.html"
