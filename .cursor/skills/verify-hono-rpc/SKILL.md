---
name: verify-hono-rpc
description: "Launch the Hono JSON-RPC server on Bun, check it is ready, drive hello, getTime, and error responses over HTTP, and capture evidence. Use after changing src/, handlers, or package.json."
---

# Verify Hono RPC Example

The primary surface is the HTTP JSON-RPC endpoint at `POST /rpc`.

## Launch

Install dependencies once per checkout, then start the server on port 3000:

```bash
bun install
bun run src/index.ts > /tmp/verify-hono-rpc/server.log 2>&1 &
SERVER_PID=$!
```

Ready means `/tmp/verify-hono-rpc/server.log` contains `Server is running on http://localhost:3000` and a `hello` request returns HTTP 200. Teardown kills only `$SERVER_PID`; never `pkill` by process name. The port is hardcoded to 3000 in `src/index.ts`, so only one instance can run at a time.

## Doctor

Run before driving when anything looks off:

```bash
curl -fsS -X POST -H 'Content-Type: application/json' http://localhost:3000/rpc \
  -d '{"jsonrpc":"2.0","method":"hello","params":{"name":"Doctor"},"id":1}'
grep -q 'Server is running' /tmp/verify-hono-rpc/server.log
```

## Drive

Drive the mapped features with the HTTP commands in `features/`. The helper runs launch, doctor, one drive, evidence capture, and cleanup in one shot:

```bash
.cursor/skills/verify-hono-rpc/scripts/drive.sh
```

## Evidence

Every run writes to `/tmp/verify-hono-rpc/<UTC timestamp>/`:

- `hello.json` — `hello` response
- `get-time.json` — `getTime` response
- `invalid-method.json` — `-32601` response
- `invalid-params.json` — `-32602` response
- `status.txt` — HTTP status codes for all four requests
- `server.log` — Bun server log
- `commands.txt` — commands that produced the above

Proof standards: every request returns HTTP 200 with `jsonrpc: "2.0"` and the matching `id`; `hello` echoes the name; `getTime` returns a parseable time string; unknown methods return `-32601`; missing params return `-32602`. Cleanup keeps this directory.

## Cleanup

```bash
kill "$SERVER_PID"
wait "$SERVER_PID" 2>/dev/null || true
```

Remove only scratch state you created, never the evidence directory.

## Helpers

`scripts/drive.sh` is executable and takes no arguments. Run it from the repository root. Do not run it while `bun run test` is running: the e2e test also spawns the server on port 3000.
