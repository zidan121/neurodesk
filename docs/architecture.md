# NEURO DESK — Technical Architecture

## Development sequence

The browser application is the first complete product and reference implementation. Finish and validate its interface, self-hosted signaling, WebRTC, file transfer and browser-supported sharing before beginning Tauri packaging. Native apps are Phase 8, not the immediate next task.

## Product decision
Installable standalone application, hybrid LAN + internet connectivity, target Windows/Linux/macOS/Android/iOS. Supabase is not required. The project operates its own signaling and optional TURN infrastructure.

## Recommended stack
| Layer | Technology | Role |
|---|---|---|
| Desktop | Tauri 2 | Windows, Linux, macOS shell and packaging |
| Mobile | Tauri 2 mobile + Swift/Kotlin bridges | Android/iOS shell and native APIs |
| UI | TypeScript + Vite, migrating current UI | Shared interface |
| Shared core | Rust workspace | Identity, pairing, discovery, transport and transfer |
| LAN discovery | mDNS/DNS-SD + native adapters | Find peers on local subnet |
| P2P transport | WebRTC DataChannels | Encrypted peer data and NAT traversal |
| Signaling | Rust, Tokio, Axum, WebSocket | Presence, rooms, SDP/ICE exchange |
| Relay | coturn | TURN fallback if direct path fails |
| Local data | SQLite + OS key storage | Preferences, trusted devices, transfer history |
| CI | GitHub Actions | Tests, builds and signed releases |

Tauri is the application shell; it does not make all OS capabilities identical. Platform-specific bridges and permission flows are required.

## Topology
```text
             Self-hosted signaling service (TLS WebSocket)
                       /                    \
                Device A                    Device B
             Tauri + Rust                 Tauri + Rust
                   \                       /
                    Encrypted WebRTC P2P
                           |
                 Direct path or coturn relay
```
Signaling coordinates sessions only. It must never store or proxy normal file payloads. TURN relays encrypted packets only when direct connectivity cannot be established.

## Hybrid connection flow
### LAN
1. Announce a temporary service using mDNS/DNS-SD.
2. Discover peer and show name/platform.
3. Both users confirm the same one-time verification phrase.
4. Establish secure direct session; no internet service is needed.

### Internet
1. Both clients open outbound TLS WebSocket connections to the self-hosted signaling endpoint.
2. Create a short-lived room and one-time pairing challenge.
3. Receiver explicitly approves the join request.
4. Exchange WebRTC SDP offer/answer and trickle ICE candidates.
5. STUN assists path discovery; coturn relays when direct P2P is blocked.
6. Remove signaling state after session establishment and expire room/presence data.

## Rust workspace boundaries
- neuro-core: domain types, identity, pairing state machine, capability negotiation.
- neuro-discovery: mDNS and native discovery adapters.
- neuro-transport: transport traits, WebRTC adapter and data-channel lifecycle.
- neuro-transfer: streaming chunks, hash verification, resume and backpressure.
- neuro-security: key-management interfaces, trust records and pairing proofs.
- services/signaling: Axum WebSocket, room lifecycle, rate limits, presence TTL.
- services/turn: coturn deployment and short-lived credential issuer.

## Pairing and trust
A six-character code is a room locator, not authentication. Use a cryptographically random room secret, short expiry (default 10 minutes), attempt limits, replay protection, explicit host approval and a verification phrase. Store trusted-device identity only after consent; allow revocation from either side.

## File transfer
Use reliable ordered DataChannels; stream chunks from disk; throttle based on bufferedAmount; hash chunks and full file; support pause/resume and interrupted transfer recovery. Do not load large files entirely into memory. File bytes bypass signaling; TURN may relay encrypted packets.

## Security
- Device private keys remain on device, protected by OS keychain/keystore.
- TLS for signaling and DTLS/SCTP encryption for WebRTC.
- Short-lived TURN credentials; no permanent secrets in clients.
- Just-in-time least-privilege permissions.
- Visible, stoppable indicators for screen capture and remote input.
- Redacted logs; never log file/clipboard content or private keys.

## Platform constraints
Windows UAC secure desktop and lock screen are not ordinary control surfaces. macOS needs Screen Recording and Accessibility permissions. Linux differs across X11/Wayland and may require desktop portals. Android capture uses user-approved MediaProjection. iOS can use user-initiated ReplayKit broadcast but does not permit unrestricted system-wide remote input or arbitrary background control.
