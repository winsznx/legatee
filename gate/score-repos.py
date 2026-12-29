"""Gate 15: shallow clone candidates and score them by reading text. Nothing from a repo is executed."""
import concurrent.futures as cf, json, os, re, subprocess, sys

root, listing = sys.argv[1], sys.argv[2]
COHORT = {
    "jan14": re.compile(r"(?<![\w.-])gpt-(4o|4\.1)(-mini)?(-\d{4}-\d{2}-\d{2})?(?![\w.-]*[\w])"),
    "gemini": re.compile(r"(?<![\w.-])gemini-2\.5-(flash|pro)(?![\w-])"),
    "anthropic": re.compile(r"claude-(sonnet-4-5(-20250929)?|sonnet-4-20250514|opus-4-20250514|opus-4-1-20250805|3-5-haiku-20241022|3-7-sonnet-20250219|3-haiku-20240307)(?![\w-])"),
}
CALL = re.compile(r"chat\.completions\.(create|parse)|responses\.(create|parse)|messages\.(create|stream)|generate_content|generateContent")
ENV = {**os.environ, "GIT_TERMINAL_PROMPT": "0", "GIT_LFS_SKIP_SMUDGE": "1"}

def score(row):
    path = os.path.join(root, row["repo"].replace("/", "__"))
    if not os.path.isdir(path):
        done = subprocess.run(["git", "-c", "core.hooksPath=/dev/null", "-c", "core.symlinks=false", "clone", "-q", "--depth", "1", f"https://github.com/{row['repo']}.git", path], env=ENV, capture_output=True, timeout=50)
        if done.returncode: return None
    ids, calls, code, data, tests = {c: 0 for c in COHORT}, 0, 0, 0, 0
    for folder, dirs, files in os.walk(path):
        dirs[:] = [d for d in dirs if d not in (".git", "node_modules", "dist", "build")]
        for name in files:
            full = os.path.join(folder, name)
            rel = os.path.relpath(full, path).lower()
            if os.path.islink(full) or os.path.getsize(full) > 1_000_000: continue
            if re.search(r"\.(jsonl|ya?ml|json)$", rel) and re.search(r"eval|example|fixture|dataset|test", rel): data += 1
            if re.search(r"(^|/)(tests?|__tests__)/|\.test\.|test_", rel): tests += 1
            if not re.search(r"\.(py|ts|tsx|js|mjs)$", rel): continue
            code += 1
            text = open(full, encoding="utf-8", errors="ignore").read()
            calls += len(CALL.findall(text))
            for cohort, pattern in COHORT.items(): ids[cohort] += len(pattern.findall(text))
    head = subprocess.run(["git", "-C", path, "rev-parse", "HEAD"], capture_output=True, text=True).stdout.strip()
    return {**row, "ids": ids, "calls": calls, "code": code, "data": data, "tests": tests, "commit": head}

rows = [json.loads(line) for line in open(listing)]
rows = [r for r in rows if r["kb"] < 4000 and r["lang"] in ("Python", "TypeScript", "JavaScript")]
print(len(rows), "to clone", file=sys.stderr)
with cf.ThreadPoolExecutor(10) as pool:
    for future in cf.as_completed([pool.submit(score, r) for r in rows]):
        try: result = future.result()
        except Exception: result = None
        if result: print(json.dumps(result), flush=True)
