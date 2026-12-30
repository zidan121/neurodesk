// Standalone NEURO DESK client configuration. No Supabase/BaaS dependency.
export const CONFIG = Object.freeze({
  appName: "NEURO DESK",
  appVersion: "0.2.0",
  connectivityMode: "hybrid",
  signaling: {
    transport: "self-hosted-websocket",
    endpoint: "",
    roomTtlSeconds: 600
  },
  ice: {
    // Development STUN only. Production TURN credentials must be short-lived.
    servers: [{ urls: ["stun:stun.l.google.com:19302"] }]
  }
});
export const isSignalingConfigured = Boolean(CONFIG.signaling.endpoint);
