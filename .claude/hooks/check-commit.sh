#!/usr/bin/env bash
# Claude Code PreToolUse hook: runs before every Bash command Claude runs.
# For a `git commit`, it blocks the command (exit 2) when:
#   1. the current branch is main,
#   2. a file that must never be committed would be included
#      (.env files, data/, SQLite databases, backups, release/), or
#   3. `npm test` or `npm run build` fails.
# Any other command passes straight through (exit 0).
# Hooks run only on the computer that has this file, not in cloud sessions,
# so the same rules also stay written in CLAUDE.md.

input=$(cat)
command=$(printf '%s' "$input" | jq -r '.tool_input.command // ""')
cwd=$(printf '%s' "$input" | jq -r '.cwd // ""')

# Only act on commands that run `git commit` (also inside `a && git commit`).
if ! printf '%s' "$command" | grep -Eq '(^|[;&|(]|[[:space:]])git([[:space:]]+-C[[:space:]]+[^[:space:]]+)?[[:space:]]+commit([[:space:]]|$)'; then
  exit 0
fi

[ -n "$cwd" ] && cd "$cwd" 2>/dev/null
root=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
cd "$root" || exit 0

# Record each check in a local log (ignored by Git) so its value can be
# judged later: date, branch, result, seconds taken.
started=$(date +%s)
note() { printf '%s\t%s\t%s\t%ss\n' "$(date '+%Y-%m-%d %H:%M')" "$(git rev-parse --abbrev-ref HEAD 2>/dev/null)" "$1" "$(( $(date +%s) - started ))" >> "$root/.claude/commit-check.log"; }

# 1. Never commit on main.
branch=$(git rev-parse --abbrev-ref HEAD 2>/dev/null)
if [ "$branch" = "main" ]; then
  note "blocked: on main"
  echo "Commit blocked: you are on main. Create a short-lived branch first (git switch -c <name>), then commit there." >&2
  exit 2
fi

# 2. Never commit secrets, personal data, backups or built installers.
#    Checks staged files and any changed or new files a `git add` in the
#    same command could pick up.
files=$( { git diff --cached --name-only; git status --porcelain | cut -c4- | sed 's/.* -> //'; } | sort -u )
blocked=$(printf '%s\n' "$files" | grep -E '(^|/)\.env(\.[^/]*)?$|(^|/)data/|\.(sqlite3?|db)$|(^|/)backup[^/]*\.json$|^release/' | grep -v '\.env\.example$')
if [ -n "$blocked" ]; then
  note "blocked: protected files"
  echo "Commit blocked: these files must never be committed (the repository is public):" >&2
  printf '%s\n' "$blocked" | sed 's/^/  /' >&2
  echo "Unstage them with: git restore --staged <file>" >&2
  exit 2
fi

# 3. Tests and build must pass.
log=$(mktemp)
if ! npm test >"$log" 2>&1; then
  note "blocked: tests failed"
  echo "Commit blocked: npm test failed. Last lines of its output:" >&2
  tail -n 40 "$log" >&2
  rm -f "$log"
  exit 2
fi
if ! npm run build >"$log" 2>&1; then
  note "blocked: build failed"
  echo "Commit blocked: npm run build failed. Last lines of its output:" >&2
  tail -n 40 "$log" >&2
  rm -f "$log"
  exit 2
fi
rm -f "$log"
note "passed"
exit 0
