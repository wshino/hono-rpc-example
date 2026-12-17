# hello

## Sub-features

Greets the caller with `Hello, <name>!`.

## How to get to it (user POV)

`POST /rpc` with `"method": "hello"` and `params: { "name": "Test" }`.

## Driving it with HTTP

```bash
curl -sS -X POST -H 'Content-Type: application/json' http://localhost:3000/rpc \
  -d '{"jsonrpc":"2.0","method":"hello","params":{"name":"Test"},"id":1}'
```

End state: HTTP 200, body `{"jsonrpc":"2.0","result":"Hello, Test!","id":1}`.

## Gotchas

`name` must be a non-empty string; an empty string is rejected with `-32602`.
