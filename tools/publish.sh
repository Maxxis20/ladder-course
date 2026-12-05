#!/bin/sh
# Publish the committed main tree to the public copy (remote "github", served by GitHub Pages).
# The public copy has its own history: one new commit per publish, with the message given here.
# Usage: tools/publish.sh "what changed"
set -eu
cd "$(dirname "$0")/.."
msg=${1:?usage: tools/publish.sh "what changed"}

# gate: nothing private in the files or the message
bad='(10|192\.168|172\.(1[6-9]|2[0-9]|3[01]))\.[0-9]+\.[0-9]+\.[0-9]+|claude\.ai/|Claude-Session|/Users/|/home/'
[ -z "$(git status --porcelain)" ] || { echo "uncommitted changes, commit first" >&2; exit 1; }
if git grep -nIE "$bad" main -- . ':!tools/publish.sh'; then echo "gate: private text in files, fix the source" >&2; exit 1; fi
if printf '%s' "$msg" | grep -qE "$bad"; then echo "gate: private text in the message" >&2; exit 1; fi

git fetch -q github main 2>/dev/null || true
parent=$(git rev-parse -q --verify refs/remotes/github/main || true)
tree=$(git rev-parse 'main^{tree}')
if [ -n "$parent" ] && [ "$(git rev-parse "$parent^{tree}")" = "$tree" ]; then echo "already published"; exit 0; fi
new=$(git commit-tree "$tree" ${parent:+-p "$parent"} -m "$msg")
git push -q github "$new:refs/heads/main"
git fetch -q github main
echo "published $(git rev-parse --short "$new")"
