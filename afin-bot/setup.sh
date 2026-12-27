#!/bin/sh
# Botning logotipi, nomi, tavsifi, menyusi va buyruqlarini qo'yadi.
set -e
cd "$(dirname "$0")"
npx tgcloud run tasks/setupBot "{ logo: '$(xxd -p web/bot/logo.jpg | tr -d '\n')' }"
