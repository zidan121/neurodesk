import { getDevice, saveDevice, renameDevice, getBrowserLabel } from "./device.js";
import { createRoomCode, buildInviteUrl, readInviteCode, isValidRoomCode } from "./pairing.js";
import { getSignalingStatus } from "./realtime.js";

const SETTINGS_KEY = "neurodesk.settings.v1";

const $ = (id) => document.getElementById(id);
let device = getDevice();
let currentRoomCode = null;
let toastTimer;

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

function deviceIconMarkup(type) {
  const symbol = type === "Mobile" ? "i-mobile" : type === "Tablet" ? "i-tablet" : "i-monitor";
  return `<svg class="device-svg"><use href="#${symbol}"/></svg>`;
}

function renderDevice() {
  $("device-name").textContent = device.name;
  $("device-detail").textContent = `${getBrowserLabel(device)} · Current device`;
  $("device-icon").innerHTML = deviceIconMarkup(device.type);
  $("device-count").textContent = "01";
  $("device-heading-count").textContent = "01";
  $("nav-device-count").textContent = "1";
  $("active-count").textContent = "00";
  $("edit-device").textContent = device.name.slice(0, 2).toUpperCase();
}

function readSettings() {
  try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}"); }
  catch { return {}; }
}

function renderSettings() {
  const settings = readSettings();
  $("settings-name").value = device.name;
  $("settings-mode").value = settings.mode || "auto";
  $("settings-endpoint").value = settings.endpoint || "";
  $("settings-device-id").textContent = device.id;
}

function saveSettings(event) {
  event.preventDefault();
  const endpoint = $("settings-endpoint").value.trim();
  if (endpoint && !/^wss?:\\/\\//i.test(endpoint)) {
    toast("URL signaling harus diawali ws:// atau wss://.");
    return;
  }
  try {
    device = renameDevice(device, $("settings-name").value);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      mode: $("settings-mode").value,
      endpoint
    }));
    renderDevice();
    renderSettings();
    toast("Pengaturan berhasil disimpan di browser ini.");
  } catch (error) { toast(error.message); }
}

async function copyDeviceId() {
  try {
    await navigator.clipboard.writeText(device.id);
    toast("Device ID berhasil disalin.");
  } catch { toast("Clipboard tidak tersedia. Pilih dan salin Device ID secara manual."); }
}

function renderStatus() {
  const status = getSignalingStatus();
  $("connection-status").textContent = status.label;
  $("room-note").textContent = status.configured
    ? "Signaling credentials detected. Complete transport setup before using cross-device pairing."
    : "Pairing is in local preview mode. Cross-device realtime signaling is not configured yet.";
}

function openRoom(code) {
  currentRoomCode = code;
  $("room-code").textContent = code;
  $("room-qr").innerHTML = "";
  $("room-modal").hidden = false;
  const inviteUrl = buildInviteUrl(code);
  if (window.QRCode) {
    new QRCode($("room-qr"), { text: inviteUrl, width: 130, height: 130, colorDark: "#10203a", colorLight: "#ffffff", correctLevel: QRCode.CorrectLevel.M });
  } else {
    $("room-qr").textContent = "QR library unavailable";
  }
}

function flyToDevice(source) {
  const target = $("device-list");
  if (!source || !target) return;
  const a = source.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const chip = document.createElement("span");
  chip.className = "fly-chip";
  chip.innerHTML = '<svg class="fly-svg"><use href="#i-link"/></svg>';
  chip.style.left = `${a.left + a.width / 2 - 17}px`;
  chip.style.top = `${a.top + a.height / 2 - 17}px`;
  chip.style.setProperty("--fly-x", `${b.left + 30 - (a.left + a.width / 2)}px`);
  chip.style.setProperty("--fly-y", `${b.top + 25 - (a.top + a.height / 2)}px`);
  $("fly-layer").append(chip);
  setTimeout(() => chip.remove(), 900);
}

function createRoom(source = $("create-room")) {
  flyToDevice(source);
  const code = createRoomCode();
  openRoom(code);
  history.replaceState(null, "", buildInviteUrl(code));
}

function joinRoom(code) {
  const clean = String(code || "").toUpperCase().replace(/\s/g, "");
  if (!isValidRoomCode(clean)) {
    toast("Kode harus terdiri dari 6 karakter yang valid.");
    return;
  }
  if (clean === currentRoomCode) {
    toast("Ini adalah ruang yang dibuat perangkat ini.");
    return;
  }
  toast(`Kode ${clean} terbaca. Signaling server belum dikonfigurasi.`);
  $("join-code").value = clean;
}

async function copyRoomCode() {
  if (!currentRoomCode) return;
  try {
    await navigator.clipboard.writeText(currentRoomCode);
    toast("Kode koneksi berhasil disalin.");
  } catch {
    toast("Tidak dapat mengakses clipboard. Salin kode secara manual.");
  }
}

function openQuickView() {
  $("quick-title").textContent = device.name;
  $("quick-detail").textContent = getBrowserLabel(device);
  $("quick-type").textContent = device.type;
  $("quick-device-icon").innerHTML = deviceIconMarkup(device.type);
  $("quick-modal").hidden = false;
}

function editName() {
  const name = prompt("Masukkan nama perangkat:", device.name);
  if (name === null) return;
  try {
    device = renameDevice(device, name);
    renderDevice();
    $("quick-title").textContent = device.name;
    toast("Nama perangkat diperbarui.");
  } catch (error) { toast(error.message); }
}

$("create-room").addEventListener("click", () => createRoom($("create-room")));
$("sticky-create").addEventListener("click", () => createRoom($("sticky-create")));
$("quick-device").addEventListener("click", openQuickView);
$("quick-rename").addEventListener("click", () => { $("quick-modal").hidden = true; editName(); });
document.querySelectorAll("[data-quick-close]").forEach(el => el.addEventListener("click", () => $("quick-modal").hidden = true));
$("quick-modal").addEventListener("click", event => { if (event.target === $("quick-modal")) $("quick-modal").hidden = true; });
$("join-form").addEventListener("submit", (event) => {
  event.preventDefault();
  joinRoom($("join-code").value);
});
$("copy-room-code").addEventListener("click", copyRoomCode);
$("edit-device").addEventListener("click", editName);
$("refresh-devices").addEventListener("click", () => { renderDevice(); renderStatus(); toast("Informasi perangkat diperbarui."); });
document.querySelectorAll("[data-close]").forEach(el => el.addEventListener("click", () => $("room-modal").hidden = true));
$("room-modal").addEventListener("click", event => { if (event.target === $("room-modal")) $("room-modal").hidden = true; });
$("mobile-menu").addEventListener("click", () => $("sidebar").classList.toggle("open"));
document.querySelectorAll(".nav-link[href^='#']").forEach(link => link.addEventListener("click", () => $("sidebar").classList.remove("open")));

renderDevice();
renderStatus();
renderSettings();
$("settings-form").addEventListener("submit", saveSettings);
$("copy-device-id").addEventListener("click", copyDeviceId);
const invite = readInviteCode();
if (invite) {
  $("join-code").value = invite;
  history.replaceState(null, "", window.location.pathname + window.location.search);
}
