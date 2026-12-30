# NEURO DESK Signaling Service

Minimal self-hosted WebSocket signaling foundation for the browser-first NEURO DESK project.

## Run locally

Requires a current stable Rust toolchain.

```powershell
cd services/signaling
cargo run
```

Default bind address: `127.0.0.1:8787`

Optional environment variables:

- `BIND_ADDR` — listen address, for example `0.0.0.0:8787`
- `RUST_LOG` — tracing filter, default `info`

Endpoints:

- `GET /health` — basic health response
- `GET /ws` — WebSocket signaling

## Initial message contract

Create a room:

```json
{"type":"create","room":"ABC234","peer_id":"browser-a"}
```

Join:

```json
{"type":"join","room":"ABC234","peer_id":"browser-b"}
```

Relay a WebRTC signaling payload:

```json
{"type":"signal","room":"ABC234","peer_id":"browser-a","payload":{"kind":"offer","sdp":"..."}}
```

Leave:

```json
{"type":"leave","room":"ABC234","peer_id":"browser-a"}
```

The server relays signaling envelopes to subscribers in the room. It does not receive or store file bytes.

## Current limitations — development only

- In-memory rooms; restart clears all sessions.
- Two-member room capacity and ten-minute room lifetime.
- The six-character room code is a locator, **not authentication**.
- No host approval, cryptographic room secret, rate limiting, origin allowlist, TLS termination, or TURN credential issuer yet.
- Do not expose this service directly to the public internet until those controls are implemented. Put it behind a TLS reverse proxy for local integration tests.
