#!/usr/bin/env bash
# Deploys the app plus the gate routes as a preview from a throwaway copy, so gate code never sits in app/.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
copy="$(mktemp -d)"
trap 'rm -rf "$copy"' EXIT
rsync -a --exclude node_modules --exclude .next --exclude internal --exclude data --exclude gate --exclude '.env*' --exclude .git --exclude .vercelignore "$root/" "$copy/"
rsync -a "$root/gate/vercel/" "$copy/"
cd "$copy"
vercel deploy --yes --target preview
