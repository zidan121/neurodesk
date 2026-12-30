// Public browser configuration only. Never put Supabase service-role keys here.
export const CONFIG = Object.freeze({
  appName: "NEURO DESK",
  appVersion: "0.1.0",
  supabaseUrl: "",
  supabaseAnonKey: "",
  signalingChannelPrefix: "neurodesk-room-",
  roomTtlSeconds: 600
});

export const isRealtimeConfigured = Boolean(CONFIG.supabaseUrl && CONFIG.supabaseAnonKey);