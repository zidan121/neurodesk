# NEURO DESK — Architecture

## Phase 1 component map

- `index.html`: semantic dashboard and dialog UI.
- `assets/css/main.css`: responsive dark futuristic design.
- `assets/js/device.js`: browser-scoped identity.
- `assets/js/pairing.js`: room-code and invite URL helpers.
- `assets/js/realtime.js`: signaling configuration boundary and RTCPeerConnection factory.
- `assets/js/app.js`: UI orchestration.

## Target connection flow

1. Device A creates a random room identifier and publishes an invitation through an authorized signaling channel.
2. Device B joins through QR/deep link or manually entered room code.
3. Device B requests admission; Device A explicitly approves.
4. Peers exchange SDP offer/answer and ICE candidates through Realtime.
5. A WebRTC DataChannel is opened.
6. Signaling subscription is removed when no longer needed; presence and room data expire.

## Security requirements before enabling signaling

- Use only public/publishable client credentials in browser code.
- Protect all channel and database access with authorization policies.
- Use high-entropy internal room identifiers; short human codes are lookup aliases, not authentication secrets.
- Require explicit host approval and bind approval to the joining peer's ephemeral session.
- Apply rate limits and short room expiry.
- Never broadcast files or sensitive payloads through signaling.
- Configure STUN and production TURN credentials with short-lived credentials.
- Do not persist SDP/ICE data longer than required.
