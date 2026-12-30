import { CONFIG, isSignalingConfigured } from "./config.js";

/*
 * Standalone transport boundary. The self-hosted signaling client and
 * connection negotiation will be implemented in a later phase.
 * No Supabase SDK or hosted BaaS is used.
 */
export function getSignalingStatus() {
  return isSignalingConfigured
    ? { configured: true, label: "Signaling endpoint set", detail: "Transport is not implemented in this prototype." }
    : { configured: false, label: "Local preview", detail: "Self-hosted signaling is planned; remote pairing is not active." };
}

export function createPeerConnection({ iceServers = CONFIG.ice.servers } = {}) {
  if (!("RTCPeerConnection" in window)) throw new Error("Browser ini belum mendukung WebRTC.");
  return new RTCPeerConnection({ iceServers });
}
