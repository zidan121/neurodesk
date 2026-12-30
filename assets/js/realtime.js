import { CONFIG } from "./config.js";

export function getSignalingEndpoint() {
  try {
    const settings = JSON.parse(localStorage.getItem("neurodesk.settings.v1") || "{}");
    return String(settings.endpoint || CONFIG.signaling.endpoint || "").trim();
  } catch { return CONFIG.signaling.endpoint; }
}

export function getSignalingStatus() {
  const endpoint = getSignalingEndpoint();
  return endpoint
    ? { configured: true, label: "Signaling configured", detail: "Endpoint saved; ready to create or join a room." }
    : { configured: false, label: "Local preview", detail: "Set a self-hosted WebSocket endpoint in Settings." };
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
    if (message.type === "signal" && message.payload) { this.dispatchEvent(new CustomEvent("signal", { detail: { ...message.payload, from_peer_id: message.peer_id } })); return; }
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
        this.removeEventListener("servererror", onError);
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
      const onError = event => { cleanup(); reject(new Error(event.detail)); };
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
  sendSignal(payload) {
    this.send({ type: "signal", room: this.room, peer_id: this.peerId, payload });
  }
  close() {
    if (this.socket && this.socket.readyState < WebSocket.CLOSING) this.socket.close();
    this.socket = null;
  }
}

export class PeerLink extends EventTarget {
  constructor(signaling, role) {
    super();
    this.signaling = signaling;
    this.role = role;
    this.pc = createPeerConnection();
    this.channel = null;
    this.remotePeerId = null;
    this.pendingIce = [];
    this.pendingTests = new Map();
    this.incomingFile = null;
    this.pendingFileDecisions = new Map();
    this.outgoingAbort = null;
    this.pc.onicecandidate = event => {
      if (event.candidate) this.signaling.sendSignal({
        kind: "ice", to_peer_id: this.remotePeerId, candidate: event.candidate
      });
    };
    this.pc.onconnectionstatechange = () => {
      this.dispatchEvent(new CustomEvent("state", { detail: this.pc.connectionState }));
    };
    this.pc.ondatachannel = event => this.attachChannel(event.channel);
    if (role === "host") this.attachChannel(this.pc.createDataChannel("neurodesk-control", { ordered: true }));
    this.signaling.addEventListener("signal", event => this.handleSignal(event.detail));
  }

  attachChannel(channel) {
    this.channel = channel;
    channel.binaryType = "arraybuffer";
    channel.onopen = () => this.dispatchEvent(new CustomEvent("channelopen"));
    channel.onclose = () => this.dispatchEvent(new CustomEvent("channelclose"));
    channel.onmessage = event => {
      let packet;
      try { packet = JSON.parse(event.data); } catch { packet = null; }
      if (packet?.type === "neurodesk:ping" && typeof packet.id === "string") {
        this.sendText(JSON.stringify({ type: "neurodesk:pong", id: packet.id }));
        return;
      }
      if (packet?.type === "neurodesk:pong" && typeof packet.id === "string") {
        const pending = this.pendingTests.get(packet.id);
        if (pending) {
          clearTimeout(pending.timer);
          this.pendingTests.delete(packet.id);
          pending.resolve({ rtt: Math.max(0, performance.now() - pending.startedAt) });
        }
        return;
      }
      if (event.data instanceof ArrayBuffer) {
        this.receiveFileChunk(event.data);
        return;
      }
      if (packet?.type === "neurodesk:file:start") {
        const maxFileSize = 100 * 1024 * 1024;
        const valid = typeof packet.id === "string" && packet.id.length <= 80
          && typeof packet.name === "string" && packet.name.length > 0 && packet.name.length <= 255
          && Number.isSafeInteger(packet.size) && packet.size >= 0 && packet.size <= maxFileSize
          && typeof packet.hash === "string" && /^[a-f0-9]{64}$/i.test(packet.hash)
          && (packet.mime == null || (typeof packet.mime === "string" && packet.mime.length <= 127));
        if (!valid || this.incomingFile) {
          this.sendText(JSON.stringify({ type: "neurodesk:file:reject", id: typeof packet.id === "string" ? packet.id : "", reason: "invalid-or-busy" }));
          this.dispatchEvent(new CustomEvent("fileerror", { detail: "File ditolak: metadata tidak valid, melebihi 100 MB, atau transfer lain sedang berlangsung." }));
          return;
        }
        this.incomingFile = { id: packet.id, name: packet.name, size: packet.size, mime: packet.mime || "application/octet-stream", hash: packet.hash, chunks: [], received: 0, accepted: false };
        this.dispatchEvent(new CustomEvent("filerequest", { detail: { id: packet.id, name: packet.name, size: packet.size, mime: packet.mime || "application/octet-stream" } }));
        return;
      }
      if (packet?.type === "neurodesk:file:accept" || packet?.type === "neurodesk:file:reject") {
        const pending = this.pendingFileDecisions.get(packet.id);
        if (pending) {
          clearTimeout(pending.timer);
          this.pendingFileDecisions.delete(packet.id);
          packet.type.endsWith(":accept") ? pending.resolve() : pending.reject(new Error("Penerima menolak file."));
        }
        return;
      }
      if (packet?.type === "neurodesk:file:end") {
        this.finishIncomingFile(packet).catch(error => this.dispatchEvent(new CustomEvent("fileerror", { detail: error.message })));
        return;
      }
      if (packet?.type === "neurodesk:file:cancel") {
        this.incomingFile = null;
        this.dispatchEvent(new CustomEvent("filecancelled"));
        return;
      }
      this.dispatchEvent(new CustomEvent("data", { detail: event.data }));
    };
  }

  acceptFile(id) {
    if (!this.incomingFile || this.incomingFile.id !== id) return;
    this.incomingFile.accepted = true;
    this.sendText(JSON.stringify({ type: "neurodesk:file:accept", id }));
    this.dispatchEvent(new CustomEvent("fileprogress", { detail: { direction: "receive", name: this.incomingFile.name, loaded: 0, total: this.incomingFile.size } }));
  }

  rejectFile(id) {
    if (!this.incomingFile || this.incomingFile.id !== id) return;
    this.incomingFile = null;
    this.sendText(JSON.stringify({ type: "neurodesk:file:reject", id }));
    this.dispatchEvent(new CustomEvent("filecancelled"));
  }

  receiveFileChunk(buffer) {
    const file = this.incomingFile;
    if (!file || !file.accepted) return;
    if (file.received + buffer.byteLength > file.size || file.received + buffer.byteLength > 100 * 1024 * 1024) {
      this.incomingFile = null;
      this.dispatchEvent(new CustomEvent("fileerror", { detail: "Data yang diterima melebihi ukuran file yang dinyatakan." }));
      return;
    }
    file.chunks.push(buffer);
    file.received += buffer.byteLength;
    this.dispatchEvent(new CustomEvent("fileprogress", { detail: { direction: "receive", name: file.name, loaded: file.received, total: file.size } }));
  }

  async finishIncomingFile(packet) {
    const file = this.incomingFile;
    if (!file || !file.accepted || packet.id !== file.id) throw new Error("Akhir transfer tidak cocok dengan file yang diterima.");
    this.incomingFile = null;
    const blob = new Blob(file.chunks, { type: file.mime });
    if (blob.size !== file.size) throw new Error("Ukuran file hasil transfer tidak sesuai.");
    const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
    const hash = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
    if (hash !== file.hash) throw new Error("Verifikasi SHA-256 gagal. File tidak disimpan.");
    this.dispatchEvent(new CustomEvent("filecomplete", { detail: { blob, name: file.name, size: file.size, hash } }));
  }

  async sendFile(file, { signal, onProgress } = {}) {
    if (!this.channel || this.channel.readyState !== "open") throw new Error("DataChannel belum terhubung.");
    if (!(file instanceof File)) throw new Error("File tidak valid.");
    if (file.size > 100 * 1024 * 1024) throw new Error("Batas ukuran file sementara adalah 100 MB.");
    const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    const hash = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
    const id = crypto.randomUUID();
    const chunkSize = 16 * 1024;
    this.sendText(JSON.stringify({ type: "neurodesk:file:start", id, name: file.name, size: file.size, mime: file.type, hash }));
    await new Promise((resolve, reject) => {
      const cleanup = () => signal?.removeEventListener("abort", onAbort);
      const onAbort = () => {
        const pending = this.pendingFileDecisions.get(id);
        if (pending) {
          clearTimeout(pending.timer);
          this.pendingFileDecisions.delete(id);
        }
        try { this.sendText(JSON.stringify({ type: "neurodesk:file:cancel", id })); } catch {}
        cleanup();
        reject(new Error("Transfer dibatalkan."));
      };
      const timer = setTimeout(() => {
        this.pendingFileDecisions.delete(id);
        cleanup();
        reject(new Error("Waktu persetujuan penerima habis."));
      }, 60000);
      this.pendingFileDecisions.set(id, {
        timer,
        resolve: () => { cleanup(); resolve(); },
        reject: error => { cleanup(); reject(error); }
      });
      signal?.addEventListener("abort", onAbort, { once: true });
      if (signal?.aborted) onAbort();
    });
    for (let offset = 0; offset < file.size; offset += chunkSize) {
      if (signal?.aborted) {
        this.sendText(JSON.stringify({ type: "neurodesk:file:cancel", id }));
        throw new Error("Transfer dibatalkan.");
      }
      await this.waitForBuffer(signal);
      if (signal?.aborted) {
        this.sendText(JSON.stringify({ type: "neurodesk:file:cancel", id }));
        throw new Error("Transfer dibatalkan.");
      }
      const chunk = await file.slice(offset, Math.min(offset + chunkSize, file.size)).arrayBuffer();
      this.channel.send(chunk);
      onProgress?.({ loaded: Math.min(offset + chunk.byteLength, file.size), total: file.size });
    }
    this.sendText(JSON.stringify({ type: "neurodesk:file:end", id }));
    return { id, hash };
  }

  waitForBuffer(signal) {
    const channel = this.channel;
    if (!channel || channel.readyState !== "open") return Promise.reject(new Error("DataChannel terputus."));
    if (channel.bufferedAmount < 512 * 1024) return Promise.resolve();
    return new Promise((resolve, reject) => {
      channel.bufferedAmountLowThreshold = 256 * 1024;
      let settled = false;
      const cleanup = () => {
        channel.removeEventListener("bufferedamountlow", onLow);
        channel.removeEventListener("close", onClose);
        signal?.removeEventListener("abort", onAbort);
      };
      const finish = (error) => {
        if (settled) return;
        settled = true;
        cleanup();
        error ? reject(error) : resolve();
      };
      const onLow = () => finish();
      const onClose = () => finish(new Error("Koneksi terputus saat menunggu antrean data."));
      const onAbort = () => finish(new Error("Transfer dibatalkan."));
      channel.addEventListener("bufferedamountlow", onLow);
      channel.addEventListener("close", onClose);
      signal?.addEventListener("abort", onAbort, { once: true });
      if (signal?.aborted) onAbort();
      else if (channel.readyState !== "open") onClose();
    });
  }

  async startOffer(peerId) {
    this.remotePeerId = peerId;
    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);
    this.signaling.sendSignal({ kind: "offer", to_peer_id: peerId, description: this.pc.localDescription });
  }

  async handleSignal(message) {
    if (!message || message.to_peer_id !== this.signaling.peerId) return;
    this.remotePeerId = message.from_peer_id || this.remotePeerId;
    try {
      if (message.kind === "offer" && this.role === "guest") {
        await this.pc.setRemoteDescription(message.description);
        await this.flushIce();
        const answer = await this.pc.createAnswer();
        await this.pc.setLocalDescription(answer);
        this.signaling.sendSignal({ kind: "answer", to_peer_id: message.from_peer_id, description: this.pc.localDescription });
      } else if (message.kind === "answer" && this.role === "host") {
        await this.pc.setRemoteDescription(message.description);
        await this.flushIce();
      } else if (message.kind === "ice" && message.candidate) {
        if (this.pc.remoteDescription) await this.pc.addIceCandidate(message.candidate);
        else this.pendingIce.push(message.candidate);
      }
    } catch (error) {
      this.dispatchEvent(new CustomEvent("error", { detail: error.message }));
    }
  }

  async flushIce() {
    for (const candidate of this.pendingIce.splice(0)) await this.pc.addIceCandidate(candidate);
  }

  sendText(text) {
    if (!this.channel || this.channel.readyState !== "open") throw new Error("DataChannel belum terhubung.");
    this.channel.send(String(text));
  }

  testRoundTrip(timeoutMs = 6000) {
    if (!this.channel || this.channel.readyState !== "open") {
      return Promise.reject(new Error("DataChannel belum terhubung."));
    }
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const startedAt = performance.now();
      const timer = setTimeout(() => {
        this.pendingTests.delete(id);
        reject(new Error("Tidak ada balasan dari perangkat pasangan."));
      }, timeoutMs);
      this.pendingTests.set(id, { resolve, reject, timer, startedAt });
      try {
        this.sendText(JSON.stringify({ type: "neurodesk:ping", id }));
      } catch (error) {
        clearTimeout(timer);
        this.pendingTests.delete(id);
        reject(error);
      }
    });
  }

  close() {
    for (const pending of this.pendingFileDecisions.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error("Koneksi ditutup sebelum penerima menyetujui file."));
    }
    this.pendingFileDecisions.clear();
    for (const pending of this.pendingTests.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error("Koneksi ditutup."));
    }
    this.pendingTests.clear();
    this.channel?.close();
    this.pc.close();
  }
}
