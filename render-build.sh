#!/usr/bin/env bash
set -euo pipefail
git init storefront-build
git -C storefront-build fetch --depth 1 https://github.com/mkrifatt/bazar-shodai-client.git 61e54d43f19c37e1691aad0c95bbc55222f9c5fb
git -C storefront-build checkout --detach FETCH_HEAD
npm --prefix storefront-build ci --include=dev
npm --prefix storefront-build run build
