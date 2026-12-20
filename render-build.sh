#!/usr/bin/env bash
set -euo pipefail
git init .storefront
git -C .storefront fetch --depth 1 https://github.com/mkrifatt/bazar-shodai-client.git 61e54d43f19c37e1691aad0c95bbc55222f9c5fb
git -C .storefront checkout --detach FETCH_HEAD
npm --prefix .storefront ci --include=dev
npm --prefix .storefront run build
