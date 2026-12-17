# getTime

## Sub-features

Returns the current time as an ISO string, or a locale string when `timezone` is supplied.

## How to get to it (user POV)

`POST /rpc` with `"method": "getTime"` and `params: { "timezone": "UTC" }`.

## Driving it with HTTP

```bash
curl -sS -X POST -H 'Content-Type: application/json' http://localhost:3000/rpc \
  -d '{"jsonrpc":"2.0","method":"getTime","params":{"timezone":"UTC"},"id":2}'
```

End state: HTTP 200, `result.time` is a string that `Date.parse` accepts.

## Gotchas

An invalid timezone throws inside `toLocaleString` and surfaces as `-32603` Internal error.
