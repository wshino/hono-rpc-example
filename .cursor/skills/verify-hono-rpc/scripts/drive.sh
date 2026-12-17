#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
EVID="/tmp/verify-hono-rpc/$STAMP"
mkdir -p "$EVID"
PORT=3000

cd "$ROOT"
if [ ! -d node_modules ]; then
  bun install > "$EVID/install.log" 2>&1
fi

bun run src/index.ts > "$EVID/server.log" 2>&1 &
SERVER_PID=$!
cleanup() {
  kill "$SERVER_PID" 2>/dev/null || true
  wait "$SERVER_PID" 2>/dev/null || true
}
trap cleanup EXIT

rpc() {
  local method="$1" params="$2" id="$3" out="$4"
  curl -sS -o "$out" -w '%{http_code}' \
    -X POST -H 'Content-Type: application/json' \
    "http://localhost:$PORT/rpc" \
    -d "{\"jsonrpc\":\"2.0\",\"method\":\"$method\",\"params\":$params,\"id\":$id}"
}

ready=0
for _ in $(seq 1 60); do
  if grep -q 'Server is running' "$EVID/server.log" 2>/dev/null; then
    ready=1
    break
  fi
  sleep 0.5
done
if [ "$ready" -ne 1 ]; then
  echo "FAIL: server not ready" >&2
  cat "$EVID/server.log" >&2
  exit 1
fi

HELLO_STATUS=$(rpc hello '{"name":"Test"}' 1 "$EVID/hello.json")
TIME_STATUS=$(rpc getTime '{"timezone":"UTC"}' 2 "$EVID/get-time.json")
INVALID_METHOD_STATUS=$(rpc nonexistentMethod '{}' 3 "$EVID/invalid-method.json")
INVALID_PARAMS_STATUS=$(rpc hello '{}' 4 "$EVID/invalid-params.json")

{
  echo "POST /rpc hello -> $HELLO_STATUS"
  echo "POST /rpc getTime -> $TIME_STATUS"
  echo "POST /rpc nonexistentMethod -> $INVALID_METHOD_STATUS"
  echo "POST /rpc hello invalid params -> $INVALID_PARAMS_STATUS"
} > "$EVID/status.txt"

cat > "$EVID/commands.txt" <<EOF2
bun run src/index.ts
curl -X POST http://localhost:$PORT/rpc -d '{"jsonrpc":"2.0","method":"hello","params":{"name":"Test"},"id":1}'
curl -X POST http://localhost:$PORT/rpc -d '{"jsonrpc":"2.0","method":"getTime","params":{"timezone":"UTC"},"id":2}'
curl -X POST http://localhost:$PORT/rpc -d '{"jsonrpc":"2.0","method":"nonexistentMethod","params":{},"id":3}'
curl -X POST http://localhost:$PORT/rpc -d '{"jsonrpc":"2.0","method":"hello","params":{},"id":4}'
EOF2

grep -q '^POST /rpc hello -> 200$' "$EVID/status.txt"
grep -q '^POST /rpc getTime -> 200$' "$EVID/status.txt"
grep -q '^POST /rpc nonexistentMethod -> 200$' "$EVID/status.txt"
grep -q '^POST /rpc hello invalid params -> 200$' "$EVID/status.txt"
grep -q '"result":"Hello, Test!"' "$EVID/hello.json"
grep -q '"jsonrpc":"2.0"' "$EVID/get-time.json"
grep -q '"time":"' "$EVID/get-time.json"
grep -q '"code":-32601' "$EVID/invalid-method.json"
grep -q '"code":-32602' "$EVID/invalid-params.json"

echo "PASS: hono-rpc server ready on http://localhost:$PORT"
cat "$EVID/status.txt"
echo "evidence: $EVID"
