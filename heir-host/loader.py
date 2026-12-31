"""Takes one job at a time from Legatee: fetch a checkpoint over HTTPS, convert it, swap it in."""
import hmac
import json
import os
import re
import subprocess
import tempfile
import threading
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = "/opt/legatee"
TOKEN = open(f"{ROOT}/secrets/token").read().strip()
ALLOWED = tuple(open(f"{ROOT}/secrets/allowed-hosts").read().split())
MAX_BYTES = 1_500_000_000
jobs: dict[str, dict] = {}
busy = threading.Lock()


def load(name: str, url: str, base: str) -> None:
    with busy, tempfile.NamedTemporaryFile(dir=f"{ROOT}/work", suffix=".tar.zst") as archive:
        try:
            jobs[name] = {"status": "downloading"}
            with urllib.request.urlopen(url, timeout=60) as response:
                size = 0
                while chunk := response.read(1 << 20):
                    size += len(chunk)
                    if size > MAX_BYTES:
                        raise ValueError("checkpoint is too large")
                    archive.write(chunk)
            archive.flush()
            jobs[name] = {"status": "converting"}
            done = subprocess.run([f"{ROOT}/bin/convert.sh", archive.name, name, base], capture_output=True, text=True, timeout=1500)
            if done.returncode:
                raise ValueError(done.stderr.strip()[-600:])
            jobs[name] = {"status": "loaded", "bytes": size}
        except (OSError, ValueError, subprocess.TimeoutExpired) as error:
            jobs[name] = {"status": "failed", "error": str(error)}


class Handler(BaseHTTPRequestHandler):
    def answer(self, status: int, body: dict) -> None:
        payload = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def allowed(self) -> bool:
        given = self.headers.get("authorization", "").removeprefix("Bearer ")
        if hmac.compare_digest(given.encode(), TOKEN.encode()):
            return True
        self.answer(401, {"error": "unauthorized"})
        return False

    def do_GET(self) -> None:
        if self.allowed():
            name = self.path.rsplit("/", 1)[-1]
            exists = re.fullmatch(r"[a-z0-9-]+", name) and os.path.exists(f"{ROOT}/adapters/{name}.gguf")
            self.answer(200, jobs.get(name, {"status": "loaded" if exists else "unknown"}))

    def do_POST(self) -> None:
        if not self.allowed():
            return
        body = json.loads(self.rfile.read(min(int(self.headers.get("content-length", 0)), 10_000)))
        name, url, base = body.get("name", ""), body.get("url", ""), body.get("base", "")
        host = re.match(r"https://([^/:@]+)/", url)
        if not re.fullmatch(r"[a-z0-9-]+", name) or not host or host[1] not in ALLOWED:
            return self.answer(400, {"error": "bad name or url"})
        if busy.locked():
            return self.answer(409, {"error": "another adapter is loading"})
        jobs[name] = {"status": "queued"}
        threading.Thread(target=load, args=(name, url, base), daemon=True).start()
        self.answer(202, jobs[name])

    def log_message(self, *_: object) -> None:
        return


ThreadingHTTPServer((os.environ.get("LEGATEE_BIND", "172.18.0.1"), 8742), Handler).serve_forever()
