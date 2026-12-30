# NEURO DESK

A browser-first, cross-device connection workspace. No native app installation is required for the planned core web features.

## Phase 1 status

This repository contains the initial responsive dashboard and browser-side foundations:

- Responsive futuristic dashboard.
- Browser device identity saved in local storage.
- Editable device name.
- Room code generation and invite URL.
- QR code invite display.
- Join-code validation and UI flow.
- WebRTC peer-connection adapter boundary.
- Supabase Realtime configuration boundary.

**Important:** Phase 1 is a frontend foundation and local preview. The current room creation/join UI does not yet establish a connection between separate browsers. Internet/LAN signaling, presence, pairing approval, and actual WebRTC session negotiation are the next implementation step.

## Run locally

Because the application uses JavaScript ES modules, serve the repository through a local HTTP server (not by opening the HTML file directly).

For example, with Python:

```bash
python -m http.server 8000
```

Then open http://localhost:8000.

Or deploy the repository to GitHub Pages.

## Configuration

Edit `assets/js/config.js`:

- `supabaseUrl`: Supabase project URL.
- `supabaseAnonKey`: Supabase publishable/anon key.

Only a public browser key may be placed in frontend code. Never put a Supabase service-role key or other server secret in this repository.

The signaling adapter must be implemented with authenticated/authorized Realtime channels, room expiry, pairing approval, presence cleanup, and strict room access controls before public use.

## Architecture

- Frontend: HTML, CSS, vanilla JavaScript ES modules.
- Device identity: localStorage (browser-scoped, not a permanent hardware identity).
- Pairing presentation: random short room code + QR invite URL.
- Signaling: Supabase Realtime (next phase; not yet connected).
- Transport: WebRTC DataChannel / RTCPeerConnection (adapter boundary included).
- NAT traversal: STUN and TURN configuration will be added and tested in the connectivity phase.

## Planned roadmap

1. Phase 1 — dashboard, identity, pairing UI and project foundation.
2. Phase 2 — Supabase Realtime signaling, presence, room lifecycle and cross-device approval.
3. Phase 3 — WebRTC connection and peer status.
4. Phase 4 — P2P file transfer.
5. Phase 5 — clipboard and screen sharing.
6. Phase 6 — TURN deployment, security hardening, testing and production release.

## Limitations

Browser permissions and platform restrictions apply. A website cannot freely control the system mouse/keyboard, read arbitrary clipboard contents, or capture a screen without explicit browser permission. Browser-based file and screen-sharing capabilities vary by browser and operating system.
