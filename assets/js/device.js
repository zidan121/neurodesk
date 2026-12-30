const STORAGE_KEY = "neurodesk.device.v1";

function detectDevice() {
  const ua = navigator.userAgent;
  let type = "Computer";
  let icon = "▣";
  if (/iPad|Tablet/i.test(ua)) { type = "Tablet"; icon = "▤"; }
  else if (/Android|iPhone|iPod/i.test(ua)) { type = "Mobile"; icon = "▯"; }
  let browser = "Browser";
  if (/Edg\//.test(ua)) browser = "Edge";
  else if (/Firefox\//.test(ua)) browser = "Firefox";
  else if (/Chrome\//.test(ua)) browser = "Chrome";
  else if (/Safari\//.test(ua)) browser = "Safari";
  return { type, icon, browser };
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? `nd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function getDevice() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved?.id && saved?.name) return { ...saved, ...detectDevice() };
  } catch { /* recover from invalid local storage */ }
  const detected = detectDevice();
  const device = { id: makeId(), name: `My ${detected.type}`, createdAt: new Date().toISOString(), ...detected };
  saveDevice(device);
  return device;
}

export function saveDevice(device) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    id: device.id, name: device.name, createdAt: device.createdAt
  }));
  return device;
}

export function renameDevice(device, name) {
  const clean = String(name || "").trim().slice(0, 32);
  if (!clean) throw new Error("Nama perangkat tidak boleh kosong.");
  return saveDevice({ ...device, name: clean });
}

export function getBrowserLabel(device) {
  return `${device.browser} · ${device.type}`;
}