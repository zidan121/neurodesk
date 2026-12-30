import { getDevice, saveDevice, renameDevice, getBrowserLabel } from "./device.js";
import { createRoomCode, buildInviteUrl, readInviteCode, isValidRoomCode } from "./pairing.js";
import { getSignalingStatus } from "./realtime.js";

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

function renderDevice() {
  $("device-name").textContent = device.name;
  $("device-detail").textContent = `${getBrowserLabel(device)} · Current device`;
  $("device-icon").textContent = device.icon;
  $("device-count").textContent = "01";
  $("device-heading-count").textContent = "01";
  $("nav-device-count").textContent = "1";
  $("active-count").textContent = "00";
  $("edit-device").textContent = device.name.slice(0, 2).toUpperCase();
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

function createRoom() {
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

function openQuickView() {\n  $("quick-title").textContent = device.name;\n  $("quick-detail").textContent = getBrowserLabel(device);\n  $("quick-type").textContent = device.type;\n  $("quick-device-icon").textContent = device.icon;\n  $("quick-modal").hidden = false;\n}\n\nfunction editName() {
  const name = prompt("Masukkan nama perangkat:", device.name);
  if (name === null) return;
  try {
    device = renameDevice(device, name);
    renderDevice();
    toast("Nama perangkat diperbarui.");
  } catch (error) { toast(error.message); }
}

$("create-room").addEventListener("click", () => createRoom($("create-room")));\n$("sticky-create").addEventListener("click", () => createRoom($("sticky-create")));\n$("quick-device").addEventListener("click", openQuickView);\n$("quick-rename").addEventListener("click", () => { $("quick-modal").hidden = true; editName(); });\ndocument.querySelectorAll("[data-quick-close]").forEach(el => el.addEventListener("click", () => $("quick-modal").hidden = true));\n$("quick-modal").addEventListener("click", event => { if (event.target === $("quick-modal")) $("quick-modal").hidden = true; });
$("join-form").addEventListener("submit", (event) => {
  event.preventDefault();
  joinRoom($("join-code").value);
});
$("copy-room-code").addEventListener("click", copyRoomCode);
$("rename-device").addEventListener("click", editName);
$("edit-device").addEventListener("click", editName);
$("refresh-devices").addEventListener("click", () => { renderDevice(); renderStatus(); toast("Informasi perangkat diperbarui."); });
document.querySelectorAll("[data-close]").forEach(el => el.addEventListener("click", () => $("room-modal").hidden = true));
$("room-modal").addEventListener("click", event => { if (event.target === $("room-modal")) $("room-modal").hidden = true; });
$("mobile-menu").addEventListener("click", () => $("sidebar").classList.toggle("open"));
document.querySelectorAll(".nav-link[href^='#']").forEach(link => link.addEventListener("click", () => $("sidebar").classList.remove("open")));

renderDevice();
renderStatus();
const invite = readInviteCode();
if (invite) {
  $("join-code").value = invite;
  history.replaceState(null, "", window.location.pathname + window.location.search);
}
