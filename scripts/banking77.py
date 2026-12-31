"""Gate 16: build the stand-in's inputs. Held-out rows are fixed by seeded hash before any training row is chosen."""
import collections, hashlib, json, pathlib, re, sys
import pyarrow.parquet as pq

src, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
SEED, HELD_OUT, TRAIN = "legatee-heldout-v1", 300, 1200
names = json.loads((src / "labels.json").read_text())
norm = lambda text: re.sub(r"[^a-z0-9]+", " ", text.lower()).strip()
rank = lambda row: hashlib.sha256(f"{SEED}:{row['text']}".encode()).hexdigest()

def load(split):
    rows = pq.read_table(src / f"{split}.parquet").to_pylist()
    return [{"text": r["text"].strip(), "label": names[r["label"]] if isinstance(r["label"], int) else r["label"]} for r in rows]

def unique(rows):
    seen, kept = set(), []
    for row in sorted(rows, key=rank):
        key = norm(row["text"])
        if key and key not in seen: seen.add(key); kept.append(row)
    return kept

train, test = load("train"), load("test")
held = unique(test)[:HELD_OUT]
tokens = [set(norm(r["text"]).split()) for r in held]
near = lambda text: any(len(a & b) / len(a | b) >= 0.8 for b in tokens) if (a := set(norm(text).split())) else True
pool = unique(train)
clean = [r for r in pool if not near(r["text"])]
by_label = collections.defaultdict(list)
for row in clean: by_label[row["label"]].append(row)
picked = []
while len(picked) < TRAIN:
    for label in sorted(by_label):
        if by_label[label] and len(picked) < TRAIN: picked.append(by_label[label].pop(0))
for name, rows in (("heldout", held), ("train-inputs", picked)):
    (out / f"{name}.jsonl").write_text("".join(json.dumps({"input": r["text"], "label": r["label"]}, ensure_ascii=False) + "\n" for r in rows))
digest = hashlib.sha256((out / "heldout.jsonl").read_bytes()).hexdigest()
print(json.dumps({"train": len(train), "test": len(test), "labels": len(names), "heldout": len(held), "heldout_labels": len({r['label'] for r in held}), "train_unique": len(pool), "near_duplicates_removed": len(pool) - len(clean), "picked": len(picked), "picked_labels": len({r['label'] for r in picked}), "heldout_sha256": digest, "leaked": len({norm(r['text']) for r in held} & {norm(r['text']) for r in picked})}))
