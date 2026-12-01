#!/usr/bin/env bash
# Called only by main workflows that already own aot-provider-results-main.
# A due LIVE refresh must precede background provider work, not compete with it.
set -euo pipefail
test "$(git diff --name-only)" = ""
test "$(git diff --cached --name-only)" = ""
due_file=$(mktemp)
trap 'rm -f "$due_file"' EXIT
GITHUB_OUTPUT="$due_file" node scripts/live-tracker-sync.cjs --check-due
if ! grep -qx 'due=true' "$due_file"; then
  echo 'AOT_LIVE_PRIORITY not due'
  exit 0
fi
node --test tests/live-tracker-sync.test.cjs
node scripts/live-tracker-sync.cjs
if git diff --quiet -- live-snapshot.json; then
  test "$(git diff --name-only)" = ""
  exit 0
fi
test "$(git diff --name-only)" = live-snapshot.json
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
git add -- live-snapshot.json
test "$(git diff --cached --name-only)" = live-snapshot.json
git commit -m 'data: priority live snapshot before background scan'
for attempt in 1 2 3; do
  if git push origin HEAD:main; then exit 0; fi
  git fetch origin main
  # Do not replay an observation if its API budget ledger or inputs changed.
  if ! git diff --quiet HEAD^ origin/main -- live-snapshot.json schedule.json tournaments.json tournament-rules.json players.json auto-sync-config.json history-sync-status.json auto-sync-status.json participation-status.json source-results/ scripts/; then
    echo 'AOT_LIVE_PRIORITY source changed; stop before further provider requests'
    exit 1
  fi
  git rebase origin/main
done
exit 1
