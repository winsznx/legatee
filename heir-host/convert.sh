#!/usr/bin/env bash
# convert.sh <checkpoint.tar.zst> <name> <base model id>: unpacks one adapter, converts it, and swaps it in.
set -euo pipefail
archive="$1" name="$2" base="$3"
[[ "$name" =~ ^[a-z0-9-]+$ ]] || { echo "bad name" >&2; exit 2; }
[ "$base" = "$(cat /opt/legatee/models/base-id)" ] || { echo "this host serves $(cat /opt/legatee/models/base-id)" >&2; exit 2; }
work="$(mktemp -d /opt/legatee/work/XXXXXX)"
trap 'rm -rf "$work"' EXIT
zstd -dc "$archive" | tar -xf - -C "$work" --no-same-owner
folder="$(dirname "$(find "$work" -name adapter_config.json | head -1)")"
/opt/legatee/venv/bin/python /opt/legatee/src/convert_lora_to_gguf.py --base-model-id "$base" --outtype f16 --outfile "$work/out.gguf" "$folder"
mv "$work/out.gguf" "/opt/legatee/adapters/$name.gguf"
date -u +%FT%TZ > /opt/legatee/adapters/.changed
