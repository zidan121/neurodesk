# NEURO DESK

Standalone cross-platform device workspace with hybrid connectivity: direct LAN connections and remote internet sessions. **Supabase is not a dependency.** Signaling and relay infrastructure will be self-hosted.

## Product stack
- Desktop: Tauri 2 (Windows, Linux, macOS).
- Mobile: Tauri 2 mobile where suitable, with native Swift/Kotlin bridges for OS-specific capabilities.
- UI: existing HTML/CSS/JavaScript, progressively migrated to TypeScript + Vite.
- Shared core: Rust workspace.
- LAN discovery: mDNS/DNS-SD with native platform adapters as needed.
- Peer transport: WebRTC DataChannels.
- Signaling: self-hosted Rust WebSocket service (Tokio + Axum).
- NAT traversal: STUN + self-hosted coturn TURN relay.
- Local persistence: SQLite; private keys stored in OS-protected key storage.

## Development order (web-first)

The browser application is developed and functionally validated first. Native installers are intentionally postponed until the web system, user flows, visual design, and self-hosted connectivity are stable. The web app is the reference implementation for the later Tauri desktop/mobile shells.

## Current state
The root website is a Phase 1 browser prototype with responsive dashboard, browser-scoped identity, device search/filter, local settings, room-code UI and QR presentation. A first Rust/Axum WebSocket signaling service scaffold now lives in `services/signaling/`; it is development-only and is not yet connected to the browser UI. Real P2P sessions are not active. The Tauri/native workspace has not been scaffolded.

## Target repository layout
```text
apps/
  desktop/       # Tauri desktop shell
  mobile/        # Tauri mobile + Swift/Kotlin bridges
  web/           # browser companion/current UI migration
crates/
  neuro-core/       # identity, pairing state machine, capabilities
  neuro-discovery/  # mDNS and native discovery adapters
  neuro-transport/  # WebRTC and transport abstraction
  neuro-transfer/   # chunking, resume, integrity, backpressure
  neuro-security/   # trust, key management interfaces
services/
  signaling/     # self-hosted Rust/Axum WebSocket service
  turn/          # coturn deployment and credential issuer
docs/
  architecture.md
  roadmap.md
  platform-capabilities.md
```

## Web-first delivery rule

Complete the browser product before starting installer packaging: finish dashboard/navigation/settings, device management, pairing UX, self-hosted signaling, WebRTC sessions, file transfer, and supported browser screen-sharing flows. Then run compatibility, security, responsive-layout and usability tests. Only after acceptance of the web release do we scaffold Tauri installers, reusing the validated UI and Rust service contracts.

## Hybrid connection flow
**LAN:** mDNS discovery → user selects peer → both devices verify a short authentication phrase → secure direct session. This path must work without internet.

**Internet:** clients connect outbound to self-hosted TLS WebSocket signaling → short-lived room and explicit approval → exchange WebRTC SDP/ICE → direct P2P if possible, coturn relay if not. Signaling carries session metadata only, never file payloads.

## Run current web prototype
```bash
python -m http.server 8000
```
Open http://localhost:8000.

## Security baseline
- TLS signaling; encrypted WebRTC peer transport.
- One-time short-lived pairing challenges, rate limits, replay protection and explicit approval.
- Device private keys remain on-device; use OS keychain/keystore.
- TURN credentials are short-lived, never hardcoded.
- File data does not pass through signaling or cloud file storage.
- Screen capture and remote input require clear consent and persistent indicators.
- Signed release artifacts and reproducible CI builds.

## Platform boundaries
Capabilities are not identical on all platforms. macOS requires screen/accessibility permissions; Linux differs between X11 and Wayland; Android screen capture requires MediaProjection consent; iOS supports user-initiated ReplayKit broadcast but not unrestricted system-wide remote input. See docs/platform-capabilities.md.
