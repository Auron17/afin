#!/bin/bash
# TinyASR'ni Android protsessorlari uchun yig'ib, tinyasr/ papkasiga qo'yadi. Model iPhone'niki bilan bir xil: ../ios/models.
# Kerak: rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android i686-linux-android
# NDK kerak emas: u faqat Expo yoki Gradle ilovani yig'ayotganda ulanadi.
set -euo pipefail
cd "$(dirname "$0")"
commit=39021c5372df3d311c9968583c60331e03ab097b
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
git clone -q --filter=blob:none --sparse https://github.com/dkaraush/tinyasr "$work/src"
git -C "$work/src" sparse-checkout set src include
git -C "$work/src" checkout -q "$commit"
export CARGO_TARGET_DIR="$work/target"
# Dvigatelning 32-bitli kodi NEON buyruqlari bilan yozilgan, Rust uni o'zi yoqmaydi
export CARGO_TARGET_ARMV7_LINUX_ANDROIDEABI_RUSTFLAGS="-C target-feature=+neon"
rm -rf tinyasr
mkdir -p tinyasr/include
cp "$work/src/include/tinyasr.h" tinyasr/include/
for pair in arm64-v8a:aarch64-linux-android armeabi-v7a:armv7-linux-androideabi x86_64:x86_64-linux-android x86:i686-linux-android; do
  target=${pair#*:}
  cargo build --release --quiet --features c-api --target "$target" --manifest-path "$work/src/Cargo.toml"
  mkdir "tinyasr/${pair%%:*}"
  cp "$work/target/$target/release/libtinyasr.a" "tinyasr/${pair%%:*}/"
done
models=../ios/models
mkdir -p "$models"
for name in uz.tzf silero_vad.onnx; do
  [ -f "$models/$name" ] && continue
  curl -fL "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/$name.gz" | gunzip > "$models/$name.part"
  mv "$models/$name.part" "$models/$name"
done
