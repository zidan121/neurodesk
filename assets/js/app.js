import { getDevice, saveDevice, renameDevice, getBrowserLabel } from "./device.js";
import { createRoomCode, buildInviteUrl, readInviteCode, isValidRoomCode } from "./pairing.js";
import { getSignalingStatus, getSignalingEndpoint, SignalingClient, PeerLink } from "./realtime.js";

const SETTINGS_KEY = "neurodesk.settings.v1";

const $ = (id) => document.getElementById(id);
let device = getDevice();
let currentRoomCode = null;
let signalingClient = null;
let peerLink = null;
let toastTimer;
let transferAbort = null;
const TRANSFER_HISTORY_KEY = "neurodesk.transfer-history.v1";
let transferStartedAt = 0;
let transferLastLoaded = 0;
let transferLastAt = 0;

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "Menghitung...";
  if (seconds < 60) return `${Math.ceil(seconds)} detik`;
  return `${Math.floor(seconds / 60)} mnt ${Math.ceil(seconds % 60)} dtk`;
}

function readTransferHistory() {
  try {
    const rows = JSON.parse(localStorage.getItem(TRANSFER_HISTORY_KEY) || "[]");
    return Array.isArray(rows) ? rows.slice(0, 30) : [];
  } catch { return []; }
}

function addTransferHistory({ name, size, direction, status }) {
  const rows = readTransferHistory();
  rows.unshift({ id: crypto.randomUUID(), name: String(name).slice(0, 180), size, direction, status, date: new Date().toISOString() });
  localStorage.setItem(TRANSFER_HISTORY_KEY, JSON.stringify(rows.slice(0, 30)));
  renderTransferHistory();
}

function renderTransferHistory() {
  const target = $("transfer-history");
  if (!target) return;
  const rows = readTransferHistory();
  target.innerHTML = rows.length ? rows.map(row => {
    const date = new Date(row.date);
    const when = Number.isNaN(date.getTime()) ? "" : date.toLocaleString("id-ID");
    const statusClass = row.status === "Selesai" ? "history-success" : row.status === "Dibatalkan" ? "history-cancel" : "history-failed";
    return `<div class="transfer-history-row"><span class="history-file-icon">↗</span><div class="history-file-main"><strong title="${escapeHtml(row.name)}">${escapeHtml(row.name)}</strong><small>${row.direction === "send" ? "Dikirim" : "Diterima"} · ${formatBytes(row.size)} · ${when}</small></div><span class="history-status ${statusClass}">${row.status}</span></div>`;
  }).join("") : '<p class="settings-help">Belum ada riwayat transfer pada browser ini.</p>';
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}

function updateTransferProgress(direction, name, loaded, total) {
  const now = performance.now();
  if (!transferStartedAt || loaded < transferLastLoaded) {
    transferStartedAt = now;
    transferLastLoaded = 0;
    transferLastAt = now;
  }
  const elapsed = Math.max((now - transferStartedAt) / 1000, 0.001);
  const percent = total ? Math.min(100, Math.round(loaded / total * 100)) : 100;
  const speed = loaded / elapsed;
  const remaining = total > loaded && speed > 0 ? (total - loaded) / speed : 0;
  $("transfer-progress").value = percent;
  $("transfer-status").textContent = `${direction === "send" ? "Mengirim" : "Menerima"} ${name} · ${percent}% · ${formatBytes(speed)}/s · ${percent >= 100 ? "Selesai" : "Sisa " + formatDuration(remaining)}`;
  transferLastLoaded = loaded;
  transferLastAt = now;
}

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
  $("device-search").value = $("device-search").value || "";
  $("device-filter").value = "all";
  $("edit-device").textContent = device.name.slice(0, 2).toUpperCase();
}

function filterDevices() {
  const query = $("device-search").value.trim().toLowerCase();
  const filter = $("device-filter").value;
  const matchesText = [device.name, device.type, device.browser, device.id].some(value => String(value).toLowerCase().includes(query));
  const matchesFilter = filter === "all" || filter === "current";
  const row = $("quick-device");
  row.hidden = !(matchesText && matchesFilter);
  if (!row.hidden) {
    $("device-list").querySelector(".empty-devices")?.remove();
  } else if (!$("device-list").querySelector(".empty-devices")) {
    const empty = document.createElement("div");
    empty.className = "empty-devices";
    empty.textContent = "Tidak ada perangkat yang cocok. Perangkat lain akan muncul setelah fitur discovery dan signaling aktif.";
    $("device-list").append(empty);
  }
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
  if (endpoint && !/^wss?:\/\//i.test(endpoint)) {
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
  $("room-note").textContent = status.detail;
}

function setPeerUiReady(ready) {
  const button = $("test-p2p");
  if (button) button.disabled = !ready;
}

function bindPeerUi(link) {
  setPeerUiReady(false);
  link.addEventListener("channelopen", () => {
    setPeerUiReady(true);
    $("send-file").disabled = false;
    $("room-expiry-text").textContent = "WebRTC DataChannel terhubung";
  });
  link.addEventListener("filerequest", event => {
    const request = event.detail;
    const sizeMb = (request.size / 1024 / 1024).toFixed(2);
    const approved = window.confirm(`Perangkat pasangan ingin mengirim file:\n\nNama: ${request.name}\nUkuran: ${sizeMb} MB\n\nTerima file ini?`);
    try {
      if (approved) {
        link.acceptFile(request.id);
        $("transfer-status").textContent = `Menerima ${request.name}...`;
        toast("File disetujui. Transfer dimulai.");
      } else {
        link.rejectFile(request.id);
        $("transfer-status").textContent = `Anda menolak ${request.name}.`;
        toast("File ditolak.");
      }
    } catch (error) { toast(error.message); }
  });
  link.addEventListener("fileprogress", event => {
    const d = event.detail;
    updateTransferProgress(d.direction, d.name, d.loaded, d.total);
  });
  link.addEventListener("filecomplete", event => {
    const { blob, name } = event.detail;
    const safeName = String(name || "neurodesk-file").replace(/[\\/\\\\\\u0000-\\u001f\\u007f]/g, "_").replace(/^\\.+$/, "file").slice(0, 180) || "neurodesk-file";
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = safeName;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    $("transfer-status").textContent = `File ${name} diterima dan SHA-256 terverifikasi.`;
    $("transfer-progress").value = 100;
    addTransferHistory({ name, size: blob.size, direction: "receive", status: "Selesai" });
    transferStartedAt = 0;
    toast("File diterima dan lolos verifikasi.");
  });
  link.addEventListener("fileerror", event => { $("transfer-status").textContent = event.detail; toast(event.detail); });
  link.addEventListener("filecancelled", () => { $("transfer-status").textContent = "Transfer dibatalkan atau ditolak perangkat pasangan."; });
  link.addEventListener("channelclose", () => {
    setPeerUiReady(false);
    $("send-file").disabled = true;
    $("cancel-transfer").disabled = true;
    $("room-expiry-text").textContent = "DataChannel terputus";
  });
}

async function sendSelectedFile() {
  const file = $("transfer-file").files[0];
  if (!file || !peerLink) return;
  transferAbort = new AbortController();
  transferStartedAt = 0;
  transferLastLoaded = 0;
  $("send-file").disabled = true;
  $("cancel-transfer").disabled = false;
  $("transfer-progress").value = 0;
  $("transfer-status").textContent = `Menyiapkan ${file.name}...`;
  try {
    await peerLink.sendFile(file, {
      signal: transferAbort.signal,
      onProgress: progress => {
        updateTransferProgress("send", file.name, progress.loaded, progress.total);
      }
    });
    $("transfer-status").textContent = `Data ${file.name} sudah dikirim ke perangkat pasangan.`;
    addTransferHistory({ name: file.name, size: file.size, direction: "send", status: "Selesai" });
  } catch (error) {
    $("transfer-status").textContent = error.message;
    addTransferHistory({ name: file.name, size: file.size, direction: "send", status: /dibatalkan/i.test(error.message) ? "Dibatalkan" : "Gagal/ditolak" });
  } finally {
    transferStartedAt = 0;
    transferAbort = null;
    $("cancel-transfer").disabled = true;
    $("send-file").disabled = !peerLink?.channel || peerLink.channel.readyState !== "open";
  }
}

function cancelTransfer() {
  transferAbort?.abort();
  $("cancel-transfer").disabled = true;
}

async function runPeerTest() {
  if (!peerLink) return;
  const button = $("test-p2p");
  button.disabled = true;
  button.textContent = "Testing...";
  $("room-note").textContent = "Mengirim ping dan menunggu balasan perangkat pasangan...";
  try {
    const result = await peerLink.testRoundTrip();
    $("room-note").textContent = `Tes dua arah berhasil. Balasan diterima dalam ${Math.round(result.rtt)} ms.`;
    toast("Tes P2P berhasil: pesan bolak-balik diterima.");
  } catch (error) {
    $("room-note").textContent = error.message;
    toast("Tes P2P gagal: " + error.message);
  } finally {
    button.textContent = "Test P2P connection";
    button.disabled = !peerLink?.channel || peerLink.channel.readyState !== "open";
  }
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

async function createRoom(source = $("create-room")) {
  const endpoint = getSignalingEndpoint();
  if (!endpoint) {
    toast("Atur Signaling WebSocket URL terlebih dahulu di Settings.");
    $("settings").scrollIntoView({ behavior: "smooth" });
    return;
  }
  flyToDevice(source);
  const code = createRoomCode();
  try {
    signalingClient?.close();
    signalingClient = new SignalingClient(endpoint);
    await signalingClient.create(code);
    peerLink?.close();
    peerLink = new PeerLink(signalingClient, "host");
    bindPeerUi(peerLink);
    peerLink.addEventListener("state", event => { $("connection-status").textContent = "WebRTC " + event.detail; });
    peerLink.addEventListener("channelopen", () => { $("active-count").textContent = "01"; $("room-note").textContent = "Koneksi WebRTC dan DataChannel berhasil dibuat."; toast("Perangkat berhasil terhubung langsung."); });
    peerLink.addEventListener("error", event => toast("WebRTC: " + event.detail));
    currentRoomCode = code;
    openRoom(code);
    $("room-note").textContent = "Room aktif. Menunggu perangkat lain meminta bergabung.";
    $("connection-status").textContent = "Room signaling aktif";
    history.replaceState(null, "", buildInviteUrl(code));
    signalingClient.addEventListener("join_requested", event => {
      const requester = event.detail.peer_id;
      const approved = window.confirm("Ada perangkat meminta bergabung ke room ini. Setujui koneksi?");
      try {
        if (approved) {
          signalingClient.approve(requester);
          toast("Permintaan perangkat disetujui.");
        } else {
          signalingClient.reject(requester);
          toast("Permintaan perangkat ditolak.");
        }
      } catch (error) { toast(error.message); }
    });
    signalingClient.addEventListener("peer_joined", event => {
      $("active-count").textContent = "01";
      peerLink.startOffer(event.detail.peer_id).catch(error => toast("Gagal membuat offer WebRTC: " + error.message));
    });
    signalingClient.addEventListener("disconnected", () => {
      $("connection-status").textContent = "Signaling terputus";
      $("active-count").textContent = "00";
    });
  } catch (error) {
    signalingClient?.close();
    signalingClient = null;
    toast(error.message || "Gagal membuat room.");
  }
}

async function joinRoom(code) {
  const clean = String(code || "").toUpperCase().replace(/\s/g, "");
  if (!isValidRoomCode(clean)) {
    toast("Kode harus terdiri dari 6 karakter yang valid.");
    return;
  }
  if (clean === currentRoomCode) {
    toast("Ini adalah ruang yang dibuat perangkat ini.");
    return;
  }
  const endpoint = getSignalingEndpoint();
  if (!endpoint) {
    toast("Atur Signaling WebSocket URL terlebih dahulu di Settings.");
    $("settings").scrollIntoView({ behavior: "smooth" });
    return;
  }
  try {
    signalingClient?.close();
    signalingClient = new SignalingClient(endpoint);
    peerLink?.close();
    peerLink = new PeerLink(signalingClient, "guest");
    bindPeerUi(peerLink);
    peerLink.addEventListener("state", event => { $("connection-status").textContent = "WebRTC " + event.detail; });
    peerLink.addEventListener("channelopen", () => { $("active-count").textContent = "01"; toast("Koneksi WebRTC dan DataChannel berhasil dibuat."); });
    peerLink.addEventListener("error", event => toast("WebRTC: " + event.detail));
    await signalingClient.join(clean);
    currentRoomCode = clean;
    $("join-code").value = clean;
    $("connection-status").textContent = "Joined room (signaling)";
    toast(`Disetujui masuk room ${clean}. Menyambungkan WebRTC...`);
    signalingClient.addEventListener("rejected", () => {
      toast("Permintaan bergabung ditolak oleh pemilik room.");
      signalingClient?.close();
      signalingClient = null;
    });
    signalingClient.addEventListener("disconnected", () => {
      $("connection-status").textContent = "Signaling terputus";
    });
  } catch (error) {
    signalingClient?.close();
    signalingClient = null;
    toast(error.message || "Gagal bergabung ke room.");
  }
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
  $("quick-device-id").textContent = device.id;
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
$("quick-copy-id").addEventListener("click", copyDeviceId);
$("device-search").addEventListener("input", filterDevices);
$("device-filter").addEventListener("change", filterDevices);
document.querySelectorAll("[data-quick-close]").forEach(el => el.addEventListener("click", () => $("quick-modal").hidden = true));
$("quick-modal").addEventListener("click", event => { if (event.target === $("quick-modal")) $("quick-modal").hidden = true; });
$("join-form").addEventListener("submit", (event) => {
  event.preventDefault();
  joinRoom($("join-code").value);
});
$("copy-room-code").addEventListener("click", copyRoomCode);
$("test-p2p").addEventListener("click", runPeerTest);
$("send-file").addEventListener("click", sendSelectedFile);
$("cancel-transfer").addEventListener("click", cancelTransfer);
$("transfer-file").addEventListener("change", () => {
  const file = $("transfer-file").files[0];
  $("transfer-status").textContent = file ? `${file.name} · ${(file.size / 1024 / 1024).toFixed(2)} MB` : "Pilih file untuk dikirim ke perangkat pasangan.";
});
$("edit-device").addEventListener("click", editName);
$("refresh-devices").addEventListener("click", () => { renderDevice(); renderStatus(); toast("Informasi perangkat diperbarui."); });
document.querySelectorAll("[data-close]").forEach(el => el.addEventListener("click", () => $("room-modal").hidden = true));
$("room-modal").addEventListener("click", event => { if (event.target === $("room-modal")) $("room-modal").hidden = true; });
$("mobile-menu").addEventListener("click", () => $("sidebar").classList.toggle("open"));
document.querySelectorAll(".nav-link[href^='#']").forEach(link => link.addEventListener("click", () => $("sidebar").classList.remove("open")));

renderDevice();
filterDevices();
renderStatus();
renderSettings();
renderTransferHistory();
$("settings-form").addEventListener("submit", saveSettings);
$("copy-device-id").addEventListener("click", copyDeviceId);
const invite = readInviteCode();
if (invite) {
  $("join-code").value = invite;
  history.replaceState(null, "", window.location.pathname + window.location.search);
}
