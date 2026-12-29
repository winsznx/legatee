#!/usr/bin/env bash
# Gate 14 fallback: branch, commit, draft PR, read, close, delete on a private scratch repo, with the gh login.
set -euo pipefail
repo="$1"; count=$(mktemp)
api(){ echo x >> "$count"; gh api -H "X-GitHub-Api-Version: 2026-03-10" "$@"; }
branch="legatee/gate-$(date +%s)"
api "repos/$repo/git/ref/heads/main" > /tmp/lt-ref; base=$(jq -r .object.sha /tmp/lt-ref)
api "repos/$repo/git/commits/$base" > /tmp/lt-c; tree=$(jq -r .tree.sha /tmp/lt-c)
api "repos/$repo/git/blobs" -f content="gate check" -f encoding=utf-8 > /tmp/lt-b; blob=$(jq -r .sha /tmp/lt-b)
api "repos/$repo/git/trees" --input - > /tmp/lt-t <<<"{\"base_tree\":\"$tree\",\"tree\":[{\"path\":\".legatee/gate.txt\",\"mode\":\"100644\",\"type\":\"blob\",\"sha\":\"$blob\"}]}"
api "repos/$repo/git/commits" --input - > /tmp/lt-n <<<"{\"message\":\"gate check\",\"tree\":\"$(jq -r .sha /tmp/lt-t)\",\"parents\":[\"$base\"]}"
api "repos/$repo/git/refs" -f ref="refs/heads/$branch" -f sha="$(jq -r .sha /tmp/lt-n)" > /dev/null
api "repos/$repo/pulls" -f title="Gate check" -f head="$branch" -f base=main -F draft=true > /tmp/lt-p; pr=$(jq -r .number /tmp/lt-p)
api "repos/$repo/pulls/$pr" | jq -c '{number,state,draft,changed_files,additions}'
api -X PATCH "repos/$repo/pulls/$pr" -f state=closed | jq -c '{number,state}'
api -X DELETE "repos/$repo/git/refs/heads/$branch"
echo "rest_calls=$(wc -l < "$count" | tr -d " ")"
