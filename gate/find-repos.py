"""Gate 15: list candidate public repos per dying-model cohort. Reads metadata only."""
import csv, json, subprocess, sys, time

QUERIES = {
    "jan14": ['"gpt-4o-mini" system prompt language:python path:src', '"gpt-4.1-mini" messages role system language:typescript', '"gpt-4o-mini" "response_format" language:python'],
    "gemini": ['"gemini-2.5-flash" generate_content prompt language:python', '"gemini-2.5-flash" generateContent language:typescript', '"gemini-2.5-pro" prompt language:python'],
    "anthropic": ['"claude-sonnet-4-5-20250929" messages.create language:python', '"claude-sonnet-4-20250514" messages.create language:typescript', '"claude-sonnet-4-5" messages create system language:python'],
}
PERMISSIVE = {"MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "ISC", "0BSD", "Unlicense"}

def gh(*args):
    out = subprocess.run(["gh", "api", *args], capture_output=True, text=True)
    return json.loads(out.stdout) if out.returncode == 0 else {"error": out.stderr.strip()}

entries = set()
for path in sys.argv[1:]:
    for row in csv.DictReader(open(path, encoding="utf-8-sig")):
        entries.add(row["repo"].strip().lower())
print("field map repos", len(entries), file=sys.stderr)

found = {}
for cohort, queries in QUERIES.items():
    for query in queries:
        result = gh("-X", "GET", "search/code", "-f", f"q={query}", "-f", "per_page=60")
        if "error" in result:
            print(cohort, result["error"][:160], file=sys.stderr)
            continue
        for item in result["items"]:
            repo = item["repository"]["full_name"]
            if repo.lower() not in entries:
                found.setdefault(repo, set()).add(cohort)
        time.sleep(7)

names = list(found)
for start in range(0, len(names), 40):
    chunk = names[start:start + 40]
    parts = [f'r{i}: repository(owner:"{n.split("/")[0]}", name:"{n.split("/")[1]}") {{ nameWithOwner createdAt pushedAt stargazerCount diskUsage isFork isArchived isTemplate primaryLanguage {{name}} licenseInfo {{spdxId}} description }}' for i, n in enumerate(chunk)]
    data = gh("graphql", "-f", "query={" + " ".join(parts) + "}").get("data") or {}
    for repo in filter(None, data.values()):
        licence = (repo["licenseInfo"] or {}).get("spdxId")
        if licence not in PERMISSIVE or repo["isFork"] or repo["isArchived"] or repo["createdAt"] >= "2026-12-01" or repo["diskUsage"] > 30000:
            continue
        print(json.dumps({"repo": repo["nameWithOwner"], "cohorts": sorted(found[repo["nameWithOwner"]]) if repo["nameWithOwner"] in found else [], "licence": licence, "created": repo["createdAt"][:10], "pushed": repo["pushedAt"][:10], "stars": repo["stargazerCount"], "kb": repo["diskUsage"], "lang": (repo["primaryLanguage"] or {}).get("name"), "about": (repo["description"] or "")[:90]}))
