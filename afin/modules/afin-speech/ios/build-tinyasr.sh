#!/bin/bash
# TinyASR'ni iPhone va simulyator uchun yig'ib, TinyASR.xcframework yaratadi, modelni yuklab oladi.
# Kerak: rustup target add aarch64-apple-ios aarch64-apple-ios-sim
set -euo pipefail
cd "$(dirname "$0")"
commit=39021c5372df3d311c9968583c60331e03ab097b
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
git clone -q --filter=blob:none --sparse https://github.com/dkaraush/tinyasr "$work/src"
git -C "$work/src" sparse-checkout set src include
git -C "$work/src" checkout -q "$commit"
export IPHONEOS_DEPLOYMENT_TARGET=16.4 CARGO_TARGET_DIR="$work/target"
mkdir "$work/include"
cp "$work/src/include/tinyasr.h" "$work/include/"
printf 'module TinyASR {\n  header "tinyasr.h"\n  export *\n}\n' > "$work/include/module.modulemap"
args=()
for target in aarch64-apple-ios aarch64-apple-ios-sim; do
  cargo build --release --quiet --features c-api --target "$target" --manifest-path "$work/src/Cargo.toml"
  args+=(-library "$work/target/$target/release/libtinyasr.a" -headers "$work/include")
done
rm -rf TinyASR.xcframework
xcodebuild -create-xcframework "${args[@]}" -output TinyASR.xcframework
cp "$work/src/LICENSE" LICENSE-TinyASR.txt
mkdir -p models
# Model aniq versiyadan olinadi va tekshiriladi: manbada almashtirilgan fayl ilovaga tushmasin
revision=7a22af6ecb5b28aab96afb92be6b528b079a4d7d
while read -r sum name; do
  if [ ! -f "models/$name" ]; then
    curl -fL "https://huggingface.co/TelegramMessenger/TinyASR/resolve/$revision/models/$name.gz" | gunzip > "models/$name.part"
    echo "$sum  models/$name.part" | shasum -a 256 -c -
    mv "models/$name.part" "models/$name"
  fi
  echo "$sum  models/$name" | shasum -a 256 -c -
done <<'SUMS'
1d792a998e99f902e9fb5222efcbf9c0672bcd933f7b547f796dc5e29586058a uz.tzf
f6f4407b41e05e277e7f5cfd9b9ae957b1dfe763c6076a934734c0b448e09b31 silero_vad.onnx
SUMS
