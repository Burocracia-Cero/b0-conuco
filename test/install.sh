#!/usr/bin/env bash
# Installs, finds and removes Conuco in an empty home, from the last commit of this repo. No login or model needed.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); source="git+file://$(git -C "$here" rev-parse --show-toplevel)"
unset CLAUDE_CONFIG_DIR OPENCODE_CONFIG_DIR OPENCODE_CONFIG XDG_CONFIG_HOME XDG_DATA_HOME XDG_STATE_HOME XDG_CACHE_HOME
HOME=$(mktemp -d); export HOME OPENCODE_SERVER_PASSWORD=ci; server=
trap '[ -z "$server" ] || kill "$server"; sleep 1; rm -rf "$HOME"' EXIT
cd "$HOME"; port=$((20000 + RANDOM % 20000))
get() { curl -fsu opencode:ci "http://127.0.0.1:$port/api/$1" 2>/dev/null; }

opencode plugin add "$source"
grep -qF "$source" .config/opencode/opencode.json
opencode serve --hostname 127.0.0.1 --port "$port" >/dev/null 2>&1 & server=$!
for i in {1..60}; do [[ $(get command) == *'"ralph"'* ]] && break; [ "$i" -lt 60 ] || { echo "/ralph never appeared"; exit 1; }; sleep 1; done
for c in conuco catch-up; do [[ $(get command) == *"\"$c\""* ]] || { echo "/$c is missing"; exit 1; }; done
opencode plugin remove "$source"
if grep -qF "$source" .config/opencode/opencode.json; then echo "the entry is still there"; exit 1; fi

if command -v claude >/dev/null; then
  claude plugin install conuco --marketplace "$(git -C "$here" rev-parse --show-toplevel)"
  hook=$(find .claude/plugins/cache -path '*plugin/claude/hook.mjs' | head -1); [ -n "$hook" ]
  echo '{"hook_event_name":"Stop","session_id":"none","cwd":"/"}' | node "$hook"
  claude plugin marketplace remove b0-conuco
  if grep -s conuco .claude/settings.json; then echo "Claude Code still has the entry"; exit 1; fi
fi
echo "install and remove: ok"
