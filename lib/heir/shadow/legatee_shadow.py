"""Shadow wrapper written by Legatee. The old model answers until the cutover date, the heir from it."""
import json
import os
import random
import threading
import urllib.request
import uuid
from datetime import date, datetime, timezone
from pathlib import Path

CONFIG = json.loads(Path(__file__).with_name("legatee.json").read_text())


def _today() -> date:
    return datetime.now(timezone.utc).date()


def _post(url: str, body: dict) -> dict:
    request = urllib.request.Request(
        url,
        json.dumps(body).encode(),
        {"content-type": "application/json", "authorization": f"Bearer {os.environ['LEGATEE_HEIR_KEY']}"},
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.load(response)


def ask_heir(messages: list[dict]) -> str:
    reply = _post(f"{CONFIG['heir']}/chat/completions", {"model": CONFIG["model"], "messages": messages})
    return reply["choices"][0]["message"]["content"]


def _shadow(messages: list[dict], old: str) -> None:
    try:
        pair = {"requestId": str(uuid.uuid4()), "input": messages[-1]["content"], "old": old, "heir": ask_heir(messages)}
        _post(CONFIG["shadow"], {"heir": CONFIG["slug"], "pairs": [pair]})
    except (OSError, KeyError, ValueError):
        return


def answer(messages: list[dict], ask_old) -> str:
    """ask_old is your existing call. It takes the messages and returns the answer text."""
    if _today() >= date.fromisoformat(CONFIG["cutover"]):
        return ask_heir(messages)
    old = ask_old(messages)
    if random.random() < CONFIG["sampleRate"]:
        threading.Thread(target=_shadow, args=(messages, old), daemon=True).start()
    return old
