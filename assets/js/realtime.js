import { CONFIG } from "./config.js";

export function getSignalingEndpoint() {
  try {
    const settings = JSON.parse(localStorage.getItem("neurodesk.settings.v1") || "{}");
    return String(settings.endpoint || CONFIG.signaling.endpoint || "").trim();
  } catch {
    return CONFIG.signaling.endpoint;
  }
}

export function getSignalingStatus() {
  const endpoint = getSignalingEndpoint();
  return endpoint
    ? { configured: true, label: "Signaling configured", detail: "Endpoint saved; connect when creating or joining a room." }
    : { configured: false, label: "Local preview", detail: "Set a self-hosted WebSocket endpoint in Settings to enable room signaling." };
}

export function createPeerConnection({ iceServers = CONFIG.ice.servers } = {}) {
  if (!("RTCPeerConnection" in window)) throw new Error("Browser ini belum mendukung WebRTC.");
  return new RTCPeerConnection({ iceServers });
}

export class SignalingClient extends EventTarget {
  constructor(endpoint) {
    super();
    if (!endpoint) throw new Error("Isi Signaling WebSocket URL terlebih dahulu di Settings.");
    if (!/^wss?:\/\//i.test(endpoint)) throw new Error("Endpoint harus menggunakan ws:// atau wss://.");
    if (location.protocol === "https:" && endpoint.startsWith("ws://")) {
      throw new Error("Halaman HTTPS membutuhkan endpoint WSS. ws:// akan diblokir browser.");
    }
    this.endpoint = endpoint;
    this.socket = null;
    this.peerId = crypto.randomUUID();
    this.room = null;
  }

  connect() {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(this.endpoint);
      this.socket = socket;
      const timeout = setTimeout(() => {
        socket.close();
        reject(new Error("Waktu koneksi signaling habis."));
      }, 8000);
      socket.addEventListener("open", () => { clearTimeout(timeout); resolve(); }, { once: true });
      socket.addEventListener("error", () => { clearTimeout(timeout); reject(new Error("Tidak dapat terhubung ke signaling server.")); }, { once: true });
      socket.addEventListener("message", event => this.handleMessage(event));
      socket.addEventListener("close", () => this.dispatchEvent(new CustomEvent("disconnected")));
    });
  }

  handleMessage(event) {
    let message;
    try { message = JSON.parse(event.data); } catch { return; }
    if (message.type === "error") {
      this.dispatchEvent(new CustomEvent("servererror", { detail: message.message || "Signaling error" }));
      return;
    }
    this.dispatchEvent(new CustomEvent(message.type || "message", { detail: message }));
  }

  send(message) {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) throw new Error("Koneksi signaling belum aktif.");
    this.socket.send(JSON.stringify(message));
  }

  async create(room) {
    await this.connect();
    this.room = room;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Server tidak mengonfirmasi pembuatan room.")), 8000);
      const onCreated = event => {
        if (event.detail.room !== room) return;
        clearTimeout(timer);
        this.removeEventListener("created", onCreated);
        resolve(event.detail);
      };
      const onError = event => {
        clearTimeout(timer);
        this.removeEventListener("created", onCreated);
        this.removeEventListener("servererror", onError);
        reject(new Error(event.detail));
      };
      this.addEventListener("created", onCreated);
      this.addEventListener("servererror", onError);
      this.send({ type: "create", room, peer_id: this.peerId });
    });
  }

  async join(room) {
    await this.connect();
    this.room = room;
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timer);
        this.removeEventListener("approved", onApproved);
        this.removeEventListener("rejected", onRejected);
        this.removeEventListener("servererror", onError);
      };
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error("Permintaan bergabung belum disetujui pemilik room."));
      }, 60000);
      const onApproved = event => {
        if (event.detail.room !== room || event.detail.peer_id !== this.peerId) return;
        cleanup();
        resolve(event.detail);
      };
      const onRejected = event => {
        if (event.detail.room !== room || event.detail.peer_id !== this.peerId) return;
        cleanup();
        reject(new Error("Permintaan bergabung ditolak oleh pemilik room."));
      };
      const onError = event => {
        cleanup();
        reject(new Error(event.detail));
      };
      this.addEventListener("approved", onApproved);
      this.addEventListener("rejected", onRejected);
      this.addEventListener("servererror", onError);
      this.send({ type: "join", room, peer_id: this.peerId });
    });
  }

  approve(targetPeerId) {
    this.send({ type: "approve", room: this.room, peer_id: this.peerId, target_peer_id: targetPeerId });
  }

  reject(targetPeerId) {
    this.send({ type: "reject", room: this.room, peer_id: this.peerId, target_peer_id: targetPeerId });
  }

  close() {
    if (this.socket && this.socket.readyState < WebSocket.CLOSING) this.socket.close();
    this.socket = null;
  }
}
