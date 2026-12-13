#!/usr/bin/env bash
# Installs everything Trade Guard needs on Termux (Android), then the Node packages.
# Safe to run again. Run it from the repo folder: ./scripts/termux-deps.sh
set -eu
cd "$(dirname "$0")/.."

if [ ! -d "${PREFIX:-/nonexistent}" ] || [ -z "${PREFIX:-}" ] || ! command -v pkg > /dev/null 2>&1; then
  echo "This script is for Termux. On other systems, install Node.js 20+ and run: npm install"
  exit 1
fi

pkg update -y
pkg upgrade -y
pkg install -y nodejs-lts git curl nano libicu termux-api
npm install --no-audit --no-fund
node -v
echo "Dependencies ready. Next: ./scripts/setup.sh"
