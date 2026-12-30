import { CONFIG, isRealtimeConfigured } from "./config.js";

/*
 * Phase 1 signaling adapter boundary.
 * Supabase Realtime transport is intentionally not activated until project URL
 * and anon key are configured. Do not use a service-role key in browser code.
 */
export function getSignalingStatus() {
  return isRealtimeConfigured
    ? { configured: true, label: "Signaling configured", detail: "Transport adapter pending validation" }
    : { configured: false, label: "Local preview", detail: "Add Supabase URL and anon key to config.js" };
}

export function getRoomChannelName(roomCode) {
  return CONFIG.signalingChannelPrefix + roomCode.toLowerCase();
}

export function createPeerConnection({ iceServers = [] } = {}) {
  if (!("RTCPeerConnection" in window)) {
    throw new Error("Browser ini belum mendukung WebRTC.");
  }
  return new RTCPeerConnection({ iceServers });
}