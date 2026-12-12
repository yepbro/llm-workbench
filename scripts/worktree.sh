#!/usr/bin/env bash
# Worktree bootstrap for llm-workbench (Linux).
#
# Prepares a fresh git worktree for local development and controls an
# isolated dev server inside it:
#
#   scripts/worktree.sh up       setup + dev (one command)
#   scripts/worktree.sh setup    install deps (npm ci), copy .env, check Node
#   scripts/worktree.sh dev      start `nuxt dev` in the background
#   scripts/worktree.sh stop     stop the dev server
#   scripts/worktree.sh status   branch / node / deps / server state
#
# Run from inside the worktree (any subdirectory); the main checkout is
# never touched. Requires: git >= 2.31, node >= 24 (via nvm when present),
# npm, curl, setsid, sha256sum.
# Design notes: AGENTS.md ("Worktree bootstrap"), DECISIONS.md (D-015).
set -euo pipefail

NODE_MIN_MAJOR=24
NODE_VERSION="${WORKBENCH_NODE_VERSION:-24}"
PORT_MIN=3100
PORT_MAX=3999
RUNTIME_DIR="logs"
RUNTIME_FILE="$RUNTIME_DIR/dev-server.json"
SERVER_LOG="$RUNTIME_DIR/dev-server.log"
DEPS_MARKER="node_modules/.lockfile-sha"
WORKTREE_ROOT=""
READY_TIMEOUT_SEC=90

die() {
  printf 'worktree.sh: %s\n' "$*" >&2
  exit 1
}

usage() {
  cat <<'EOF'
Usage: scripts/worktree.sh <up|setup|dev|stop|status>

Run from inside a git worktree of this repository (any subdirectory;
never from the main checkout). `setup` is idempotent; `dev` picks a free
port in 3100-3999 (wrapping within the range) and starts the server with
--strictPort, so the port never silently moves.
EOF
}

# Resolve the worktree root, refuse to run in the main checkout, then chdir
# to the root so every relative state path is stable regardless of CWD.
ensure_worktree() {
  git rev-parse --is-inside-work-tree >/dev/null 2>&1 \
    || die "not inside a git repository"
  local root main
  root="$(git rev-parse --path-format=absolute --show-toplevel)"
  main="$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")"
  [[ "$root" != "$main" ]] \
    || die "this is the main checkout; run inside a worktree instead"
  WORKTREE_ROOT="$root"
  cd "$WORKTREE_ROOT"
}

git_branch() {
  local branch
  branch="$(git branch --show-current)"
  [[ -n "$branch" ]] || branch="$(git rev-parse --short HEAD)"
  printf '%s\n' "$branch"
}

use_node() {
  if [[ -f "$HOME/.nvm/nvm.sh" ]]; then
    # shellcheck disable=SC1090,SC1091
    source "$HOME/.nvm/nvm.sh"
    nvm use "$NODE_VERSION" >/dev/null \
      || die "Node $NODE_VERSION is not installed in nvm (check: nvm ls)"
  fi
  command -v node >/dev/null 2>&1 || die "node not found; install Node >= $NODE_MIN_MAJOR"
  local major
  major="$(node -p 'process.versions.node.split(".")[0]')"
  [[ "$major" -ge "$NODE_MIN_MAJOR" ]] \
    || die "Node >= $NODE_MIN_MAJOR required (package.json engines), got $(node -v)"
}

# True when a TCP port is free on 127.0.0.1.
port_free() {
  NODE_PORT="$1" node -e 'const s=require("net").createServer();s.once("error",()=>process.exit(1));s.listen(Number(process.env.NODE_PORT),"127.0.0.1",()=>s.close(()=>process.exit(0)));' 2>/dev/null
}

# Deterministic per-worktree port: sha256 of the worktree path picks the
# starting offset in [PORT_MIN, PORT_MAX], probing wraps within the range.
pick_port() {
  local hash offset range i port
  hash="$(printf '%s' "$WORKTREE_ROOT" | sha256sum | cut -c1-8)"
  range=$((PORT_MAX - PORT_MIN + 1))
  offset=$((0x$hash % range))
  for ((i = 0; i < range; i++)); do
    port=$((PORT_MIN + (offset + i) % range))
    if port_free "$port"; then
      printf '%s\n' "$port"
      return 0
    fi
  done
  return 1
}

# Read a field from the runtime JSON file. Always exits 0; prints an empty
# string when the file or the field is missing/corrupt.
runtime_field() {
  [[ -f "$RUNTIME_FILE" ]] || return 0
  node -e 'try{const v=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))[process.argv[2]];process.stdout.write(v===undefined||v===null?"":String(v))}catch(e){}' \
    "$RUNTIME_FILE" "$1"
}

# Read a field from the Nuxt dev-server lock file (.nuxt/nuxt.lock).
lock_field() {
  node -e 'try{const v=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))[process.argv[2]];process.stdout.write(v===undefined||v===null?"":String(v))}catch(e){}' \
    "$WORKTREE_ROOT/.nuxt/nuxt.lock" "$1"
}

# True when the process group `$1` exists and at least one of its members
# runs with CWD inside this worktree. Guards `stop`/`dev` against stale
# runtime records whose PID was reused by an unrelated process.
group_is_ours() {
  local pgid="$1"
  [[ -n "$pgid" ]] || return 1
  kill -0 -- "-$pgid" 2>/dev/null || return 1
  local p
  while read -r p; do
    if [[ "$(readlink "/proc/$p/cwd" 2>/dev/null)" == "$WORKTREE_ROOT" ]]; then
      return 0
    fi
  done < <(ps -eo pid=,pgid= | awk -v g="$pgid" '$2 == g {print $1}')
  return 1
}

# Signal TERM to the process group, wait, then KILL as a fallback.
kill_group() {
  local pgid="$1" i
  kill -- -"$pgid" 2>/dev/null || return 0
  for ((i = 0; i < 20; i++)); do
    kill -0 -- "-$pgid" 2>/dev/null || return 0
    sleep 0.5
  done
  kill -9 -- -"$pgid" 2>/dev/null || true
}

# Remove the runtime record; on failure paths also terminate the server
# group so no orphan keeps holding the port.
dev_cleanup() {
  local pid="$1"
  if [[ -n "$pid" ]] && kill -0 -- "-$pid" 2>/dev/null; then
    kill_group "$pid"
  fi
  rm -f "$RUNTIME_FILE"
}

write_runtime() {
  local pid="$1" port="$2"
  printf '{"pid":%s,"port":%s,"url":"http://127.0.0.1:%s/","startedAt":"%s"}\n' \
    "$pid" "$port" "$port" "$(date -Is)" >"$RUNTIME_FILE"
}

cmd_setup() {
  ensure_worktree
  use_node
  local main_root
  main_root="$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")"

  if [[ -f .env ]]; then
    echo ".env: already present (kept as is)"
  elif [[ -f "$main_root/.env" ]]; then
    cp "$main_root/.env" .env
    echo ".env: copied from the main checkout"
  elif [[ -f .env.example ]]; then
    cp .env.example .env
    echo ".env: created from .env.example (provider keys are empty - fine for UI-only use)"
  else
    echo ".env: WARNING nothing to copy from"
  fi

  local want_sha have_sha
  want_sha="$(sha256sum package-lock.json | cut -d' ' -f1)"
  have_sha="$(cat "$DEPS_MARKER" 2>/dev/null || true)"
  if [[ "$have_sha" == "$want_sha" ]]; then
    echo "deps: up to date (npm ci skipped)"
  else
    echo "deps: running npm ci (prefer-offline)..."
    npm ci --prefer-offline --no-audit --no-fund
    mkdir -p node_modules
    printf '%s\n' "$want_sha" >"$DEPS_MARKER"
  fi

  echo
  echo "== worktree ready =="
  echo "branch: $(git_branch)"
  echo "node:   $(node -v)"
  echo "dev:    scripts/worktree.sh up"
}

cmd_dev() {
  ensure_worktree
  use_node
  command -v curl >/dev/null 2>&1 || die "curl is required for the readiness check"

  local running_pid
  running_pid="$(runtime_field pid)"
  if [[ -n "$running_pid" ]] && group_is_ours "$running_pid"; then
    echo "dev server already running: $(runtime_field url) (pid $running_pid)"
    exit 0
  fi
  rm -f "$RUNTIME_FILE"

  local port pid url code i lock_pid lock_port lock_pgid
  port="$(pick_port)" || die "no free port in [$PORT_MIN, $PORT_MAX]"
  url="http://127.0.0.1:$port/"
  mkdir -p "$RUNTIME_DIR"
  printf '\n=== dev started %s (port %s) ===\n' "$(date -Is)" "$port" >>"$SERVER_LOG"

  # --strictPort: a busy port must fail the server, never let Nuxt silently
  # move it to its own fallback range.
  setsid nohup npm run dev -- --port "$port" --host 127.0.0.1 --strictPort >>"$SERVER_LOG" 2>&1 &
  pid=$!
  write_runtime "$pid" "$port"
  echo "starting dev server on port $port (pid $pid, log: $SERVER_LOG)..."

  for ((i = 0; i < READY_TIMEOUT_SEC; i++)); do
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "$url" || true)"
    if [[ "$code" == "200" ]] && group_is_ours "$pid"; then
      # Confirm the responder is really our server via the Nuxt lock file:
      # its pid must exist and belong to our process group.
      lock_pid="$(lock_field pid)"
      if [[ -n "$lock_pid" ]] && kill -0 "$lock_pid" 2>/dev/null; then
        lock_pgid="$(ps -o pgid= -p "$lock_pid" 2>/dev/null | tr -d '[:space:]')"
        if [[ "$lock_pgid" != "$pid" ]]; then
          dev_cleanup "$pid"
          die "port $port is served by a foreign process (lock pid $lock_pid); our group was terminated"
        fi
        lock_port="$(lock_field port)"
        if [[ "$lock_port" =~ ^[0-9]+$ ]] && [[ "$lock_port" != "$port" ]]; then
          port="$lock_port"
          write_runtime "$pid" "$port"
          url="http://127.0.0.1:$port/"
        fi
      fi
      echo "ready: $url"
      exit 0
    fi
    if ! kill -0 "$pid" 2>/dev/null; then
      rm -f "$RUNTIME_FILE"
      die "dev server exited during startup; last log lines:
$(tail -20 "$SERVER_LOG")"
    fi
    sleep 1
  done

  dev_cleanup "$pid"
  die "dev server not ready in ${READY_TIMEOUT_SEC}s; group terminated; log: $SERVER_LOG"
}

cmd_stop() {
  ensure_worktree
  local pid port
  pid="$(runtime_field pid)"
  if [[ -z "$pid" ]] || ! group_is_ours "$pid"; then
    rm -f "$RUNTIME_FILE"
    echo "dev server is not running"
    exit 0
  fi
  port="$(runtime_field port)"
  kill_group "$pid"
  rm -f "$RUNTIME_FILE"
  echo "dev server stopped (was on port $port)"
}

cmd_status() {
  ensure_worktree
  use_node >/dev/null 2>&1 || true
  echo "node:   $(node -v 2>/dev/null || echo 'not found')"
  echo "branch: $(git_branch)"
  if [[ -f "$DEPS_MARKER" ]]; then
    echo "deps:   installed"
  else
    echo "deps:   missing (run: scripts/worktree.sh setup)"
  fi
  local pid port url code
  pid="$(runtime_field pid)"
  if [[ -n "$pid" ]] && group_is_ours "$pid"; then
    port="$(runtime_field port)"
    url="http://127.0.0.1:$port/"
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "$url" || true)"
    if [[ "$code" == "200" ]]; then
      echo "server: running pid $pid, $url (responding)"
    else
      echo "server: running pid $pid, $url (not responding yet)"
    fi
  else
    if [[ -f "$RUNTIME_FILE" ]]; then
      rm -f "$RUNTIME_FILE"
      echo "server: stopped (stale runtime record removed)"
    else
      echo "server: stopped"
    fi
  fi
}

cmd_up() {
  cmd_setup
  cmd_dev
}

case "${1:-}" in
  up) cmd_up ;;
  setup) cmd_setup ;;
  dev) cmd_dev ;;
  stop) cmd_stop ;;
  status) cmd_status ;;
  -h | --help | help) usage ;;
  '') usage >&2; exit 1 ;;
  *) die "unknown command: $1 (see scripts/worktree.sh help)" ;;
esac
