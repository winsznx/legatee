# Setting up an heir host

These are the commands that built the host behind the live site: Ubuntu 24.04, x86-64, 2 cores and 3 GB set aside for the heir. The box also runs other projects, so everything lives under `/opt/legatee`, runs as the user `legatee`, and every service is named `legatee-*`. Run them from a clone of this repo, as a user with sudo.

## 1. User and folders

```bash
sudo useradd --system --create-home --home-dir /opt/legatee --shell /usr/sbin/nologin legatee
sudo mkdir -p /opt/legatee/{bin,llama,models,adapters,work,secrets}
sudo install -m 755 heir-host/{start.sh,convert.sh,loader.py} /opt/legatee/bin/
sudo chown -R legatee:legatee /opt/legatee
sudo chmod 750 /opt/legatee
sudo chmod 700 /opt/legatee/secrets
```

## 2. llama.cpp

`v1.2.0` names the nightly build it was made from. The release binaries need `libgomp1`.

```bash
sudo apt-get install -y libgomp1 zstd
tag=$(curl -fsSL https://github.com/ggml-org/llama.cpp/releases/download/v1.2.0/nightly-tag.txt | tr -d '\n ')
mkdir /tmp/legatee-llama
curl -fsSL "https://github.com/ggml-org/llama.cpp/releases/download/$tag/llama-$tag-bin-ubuntu-x64.tar.gz" | tar -xz -C /tmp/legatee-llama --no-same-owner
sudo cp -a "$(dirname "$(find /tmp/legatee-llama -name llama-server | head -1)")"/. /opt/legatee/llama/
sudo chown -R legatee:legatee /opt/legatee/llama
```

If the box can't take the package, unpack `libgomp1` into `/opt/legatee/llama` instead. That's what the live host does, so nothing outside `/opt/legatee` changed.

## 3. The converter

```bash
sudo -u legatee -H bash <<'SETUP'
set -euo pipefail
cd /opt/legatee
git clone -q --depth 1 --branch v1.2.0 https://github.com/ggml-org/llama.cpp src
curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR=/opt/legatee/bin UV_NO_MODIFY_PATH=1 sh
bin/uv venv venv
bin/uv pip install --python venv/bin/python torch --index-url https://download.pytorch.org/whl/cpu
bin/uv pip install --python venv/bin/python transformers safetensors sentencepiece protobuf ./src/gguf-py
SETUP
```

## 4. The base model

One host serves one base model. The adapters have to be trained on it.

```bash
sudo -u legatee curl -fsSL -o /opt/legatee/models/base.gguf \
  https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/main/Qwen3.5-2B-Q4_K_M.gguf
echo Qwen/Qwen3.5-2B | sudo -u legatee tee /opt/legatee/models/base-id
```

## 5. Secrets

The token is what `HEIR_HOST_TOKEN` holds. The loader only downloads from the hosts you list.

```bash
openssl rand -hex 32 | sudo -u legatee tee /opt/legatee/secrets/token > /dev/null
echo your-legatee-site.example | sudo -u legatee tee /opt/legatee/secrets/allowed-hosts > /dev/null
sudo chmod 600 /opt/legatee/secrets/*
```

## 6. Services

```bash
sudo install -m 644 heir-host/legatee-{heir,loader,reload}.service heir-host/legatee-reload.path /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now legatee-heir.service legatee-loader.service legatee-reload.path
```

Both servers listen on `172.18.0.1`, the Docker bridge the live box's Caddy container reaches. If your proxy runs on the host itself, set the address with a drop-in for each of the two services:

```bash
for service in legatee-heir legatee-loader; do
  sudo mkdir -p "/etc/systemd/system/$service.service.d"
  printf '[Service]\nEnvironment=LEGATEE_BIND=127.0.0.1\n' | sudo tee "/etc/systemd/system/$service.service.d/bind.conf"
done
sudo systemctl daemon-reload
sudo systemctl restart legatee-heir legatee-loader
```

## 7. The proxy

Add the block in `Caddyfile.snippet` to your Caddyfile with your own hostname, and the bind address from step 6. Run `caddy validate` before `caddy reload`. Nothing else in the file changes.

## 8. Check it

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://your-heir-host.example/lora-adapters
curl -s https://your-heir-host.example/health
```

The first prints `401`, because it has no token. The second answers once the base model is loaded. Put the address in `HEIR_HOST_URL` and the token in `HEIR_HOST_TOKEN`.

## How an adapter arrives

The site posts a job to `/loader/load` with a signed address for the checkpoint. The loader downloads it, runs `convert.sh`, and moves the result into `adapters/`. `legatee-reload.path` sees the change and restarts `legatee-heir`, and only that.
