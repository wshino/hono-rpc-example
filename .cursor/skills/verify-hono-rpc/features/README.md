# Hono RPC feature map

The server exposes one endpoint, `POST /rpc`, registered in `src/index.ts`. Handlers are loaded from `src/handlers/`.

- [hello](hello.md) — greet a caller by name
- [getTime](get-time.md) — return the current time, optionally in a timezone
- [errors](errors.md) — JSON-RPC method-not-found and invalid-params responses
