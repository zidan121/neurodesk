const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function createRoomCode() {
  const bytes = new Uint8Array(6);
  if (globalThis.crypto?.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, n => ALPHABET[n % ALPHABET.length]).join("");
}

export function buildInviteUrl(code) {
  const url = new URL(window.location.href);
  url.hash = `room=${encodeURIComponent(code)}`;
  return url.toString();
}

export function readInviteCode() {
  const params = new URLSearchParams(window.location.hash.slice(1));
  return (params.get("room") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}

export function isValidRoomCode(code) {
  return /^[A-HJ-NP-Z2-9]{6}$/.test(String(code).toUpperCase());
}