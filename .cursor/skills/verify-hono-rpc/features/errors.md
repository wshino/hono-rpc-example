# errors

## Sub-features

JSON-RPC error responses for an unknown method (`-32601`) and invalid params (`-32602`).

## How to get to it (user POV)

Send `POST /rpc` with a method that does not exist, or omit a required param.

## Driving it with HTTP

```bash
curl -sS -X POST -H 'Content-Type: application/json' http://localhost:3000/rpc \
  -d '{"jsonrpc":"2.0","method":"nonexistentMethod","params":{},"id":3}'
curl -sS -X POST -H 'Content-Type: application/json' http://localhost:3000/rpc \
  -d '{"jsonrpc":"2.0","method":"hello","params":{},"id":4}'
```

End state: both return HTTP 200; the first has `error.code === -32601`, the second `error.code === -32602`.

## Gotchas

JSON-RPC errors intentionally use HTTP 200; only malformed request envelopes return HTTP 400.
