# NEURO DESK — Web-first Implementation Roadmap

**Development order is fixed:** finish the web system and interface first. Do not start packaging installable applications until the web product has passed functional, security, responsive and usability acceptance tests. The web application becomes the reference UI and workflow for the later Tauri apps.

## Phase 0 — Architecture baseline
- [x] Confirm standalone hybrid direction.
- [x] Remove Supabase as a required dependency.
- [x] Define self-hosted signaling and coturn.
- [x] Define future Tauri 2 + Rust native architecture.
- [x] Document platform capability boundaries.

## Phase 1 — Web dashboard and design system
- [x] Futuristic responsive dashboard, effects and SVG icon system.
- [x] Browser device identity and rename.
- [x] Room-code and QR invitation presentation.
- [ ] Finish responsive navigation and all page layouts.
- [ ] Add settings, connection preferences and theme/accessibility controls.
- [ ] Add real device list states: current, discovered, paired, offline.
- [ ] Add reusable dialogs, notifications, empty/loading/error states.
- [ ] Add automated UI and accessibility tests.

**Exit:** complete, consistent, responsive web UI with no placeholder or dead controls.

## Phase 2 — Web application foundations
- [ ] Migrate vanilla modules to TypeScript + Vite in a controlled change.
- [ ] Define typed device, peer, session, capability and transfer models.
- [ ] Add IndexedDB for web-side preferences and session history.
- [ ] Add client-side diagnostics and browser capability detection.
- [ ] Add API boundary for signaling and transport; no Supabase SDK.

**Exit:** maintainable web app with validated models and clear service boundaries.

## Phase 3 — Self-hosted signaling service
- [x] Scaffold Rust/Tokio/Axum WebSocket signaling service with health and WebSocket endpoints.
- [x] Add initial two-peer room and signaling relay contract.
- [ ] Add automated compile checks and integration tests.
- [ ] Add short-lived rooms, presence heartbeat and cleanup.
- [ ] Add authentication, one-time pairing challenges, rate limits and host approval.
- [ ] Add health endpoint, structured redacted logs and deployment files.
- [ ] Deploy TLS endpoint when VPS/domain are available.

**Exit:** two browser clients can discover each other through the service and safely exchange session metadata.

## Phase 4 — Real hybrid WebRTC connection
- [ ] Implement SDP offer/answer and trickle ICE.
- [ ] Add STUN configuration and coturn TURN fallback.
- [ ] Show connecting, connected, reconnecting, direct and relayed states.
- [ ] Add disconnect, timeout, retry and cleanup handling.
- [ ] Test same-LAN and different-network cases.

**Exit:** real browser-to-browser data channel works over LAN and internet, direct where possible and TURN-relayed when required.

## Phase 5 — Web file transfer
- [ ] Send/receive files over WebRTC DataChannel.
- [ ] Add streaming chunks, backpressure and integrity verification.
- [ ] Add progress, queue, cancel and retry.
- [ ] Add pause/resume where browser storage and session lifecycle allow.
- [ ] Test large files, mobile browsers and low-memory devices.

**Exit:** supported browser pairs can reliably transfer files without storing payloads on signaling.

## Phase 6 — Web clipboard and screen sharing
- [ ] Clipboard text sharing with explicit user action and permission handling.
- [ ] Screen capture using browser getDisplayMedia with clear consent.
- [ ] Adaptive video quality, mute/stop controls and session indicator.
- [ ] Document browser/OS limitations; no silent background capture.

**Exit:** consent-based sharing works on supported browsers and gracefully explains unsupported capabilities.

## Phase 7 — Web quality and release candidate
- [ ] Cross-browser tests (Chrome, Edge, Firefox, Safari where supported).
- [ ] Mobile responsive and permission tests.
- [ ] Security review: room guessing, replay, unauthorized join, abuse/rate limits.
- [ ] Performance and reconnect tests.
- [ ] Final visual polish and documentation.
- [ ] Public web beta acceptance.

**Exit:** web app is feature-complete for its declared browser capability matrix and is stable enough to become the native reference.

## Phase 8 — Installable applications (only after web acceptance)
- [ ] Scaffold Tauri 2 desktop and mobile shells.
- [ ] Reuse the validated web UI and service contracts.
- [ ] Add Rust native core and secure OS key storage.
- [ ] Add mDNS/native LAN discovery and platform-specific adapters.
- [ ] Add native screen/input integrations where permitted.
- [ ] Build, sign and test Windows, Linux, macOS, Android and iOS packages.

**Exit:** native apps reuse proven workflows and add native-only capabilities without destabilizing the web product.
