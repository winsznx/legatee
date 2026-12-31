"""Writes the stand-in's fixed system prompt: 77 intents, one training-split example each, none of them a held-out or training row."""
import json, pathlib, re, subprocess, sys
import pyarrow.parquet as pq
src, rows, out = map(pathlib.Path, sys.argv[1:4])
names = json.loads((src / "labels.json").read_text())
norm = lambda t: re.sub(r"[^a-z0-9]+", " ", t.lower()).strip()
used = {norm(json.loads(l)["input"]) for f in ("heldout", "train-inputs") for l in (rows / f"{f}.jsonl").open()}
example = {}
for r in pq.read_table(src / "train.parquet").to_pylist():
    label = names[r["label"]] if isinstance(r["label"], int) else r["label"]
    text = " ".join(r["text"].split())
    if norm(text) not in used and 25 <= len(text) <= 90: example.setdefault(label, text)
missing = [n for n in names if n not in example]
assert not missing, missing
prompt = "You sort messages that customers send to a bank's support chat. Read the message and answer with exactly one intent from the list below. Answer with the intent only, spelled as it is in the list, with no other words.\n\nIntents, each with one example message:\n"
prompt += "".join(f"- {n}: {example[n]}\n" for n in names)
out.write_text(prompt)
print(len(prompt), "chars")
