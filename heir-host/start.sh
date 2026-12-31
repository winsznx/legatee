#!/usr/bin/env bash
set -euo pipefail
cd /opt/legatee
loras=()
for adapter in adapters/*.gguf; do
  [ -e "$adapter" ] && loras+=(--lora "$adapter")
done
export LD_LIBRARY_PATH=/opt/legatee/llama
exec /opt/legatee/llama/llama-server \
  --model models/base.gguf "${loras[@]}" --lora-init-without-apply \
  --host "${LEGATEE_BIND:-172.18.0.1}" --port 8741 \
  --api-key-file secrets/token \
  --threads 2 --ctx-size 8192 --parallel 2 --cache-ram 128 --jinja --no-webui --metrics
