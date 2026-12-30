# NEURO DESK — Roadmap

## Phase 0 — Architecture baseline
- [x] Confirm standalone hybrid direction.
- [x] Remove Supabase as a required dependency.
- [x] Select Tauri 2 + Rust core direction.
- [x] Define self-hosted signaling and coturn roles.
- [x] Document platform capability boundaries.
- [ ] Add workspace and CI baseline.

Exit: architecture and repository layout agreed.

## Phase 1 — UI prototype (current baseline)
- [x] Futuristic responsive dashboard and effects.
- [x] Browser-scoped device identity and rename.
- [x] Pairing code and QR presentation.
- [ ] Migrate UI to TypeScript/Vite.
- [ ] Add accessibility and automated UI tests.

Exit: shared UI builds reproducibly. Pairing remains UI-only until later phases.

## Phase 2 — Native application foundation
- [ ] Scaffold Tauri 2 desktop targets (Windows/Linux/macOS).
- [ ] Scaffold Android and iOS targets.
- [ ] Create Rust workspace and UI-to-core command/event contract.
- [ ] Add SQLite preferences and secure device identity.
- [ ] Add platform capability detection and permission onboarding.
- [ ] Add CI build matrix.

Exit: app launches on all selected target platforms and stores device identity securely.

## Phase 3 — LAN discovery and pairing
- [ ] Implement mDNS/DNS-SD and platform adapters.
- [ ] Show nearby peers and capabilities.
- [ ] Add one-time pairing challenge, verification phrase and host approval.
- [ ] Persist/revoke trusted devices.
- [ ] Test guest Wi-Fi, client isolation and local-network permissions.

Exit: two devices pair on the same LAN without internet.

## Phase 4 — Self-hosted internet signaling
- [ ] Build Rust/Axum WebSocket service.
- [ ] Add room TTL, presence heartbeat, rate limiting and cleanup.
- [ ] Add session authentication and pairing authorization.
- [ ] Exchange SDP/ICE candidates.
- [ ] Deploy TLS endpoint and health checks.
- [ ] Deploy coturn with short-lived credentials.

Exit: devices on different networks connect directly where possible and via TURN fallback otherwise.

## Phase 5 — P2P file transfer
- [ ] Reliable DataChannel protocol.
- [ ] Chunked streaming, hashes and backpressure.
- [ ] Pause/resume and recovery.
- [ ] Queue, progress and history.
- [ ] Large-file and low-memory tests.

Exit: reliable transfer without file storage on signaling.

## Phase 6 — Clipboard and screen sharing
- [ ] Consent-based clipboard sync.
- [ ] Native screen capture and permission flow.
- [ ] Adaptive quality and bandwidth controls.
- [ ] Visible session indicator and immediate stop.
- [ ] Per-platform test matrix.

## Phase 7 — Remote input and advanced features
- [ ] Desktop input adapters where supported and authorized.
- [ ] Android capability evaluation through supported APIs.
- [ ] Clearly mark iOS system-wide remote input as unsupported.
- [ ] Multi-device routing and hotkeys.
- [ ] Security review and abuse testing.

## Phase 8 — Public beta
- [ ] Threat model and external security review.
- [ ] Signed desktop/mobile artifacts.
- [ ] Reproducible builds, upgrade and rollback tests.
- [ ] Privacy-preserving opt-in diagnostics.
- [ ] Documentation, support and release channels.

## Recommended first native alpha
Device identity + trusted devices, LAN discovery + secure pairing, remote signaling + TURN fallback, and P2P file transfer. Clipboard, screen sharing and remote input follow after transport/security are stable.
