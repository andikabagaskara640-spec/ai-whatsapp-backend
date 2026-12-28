import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  isJidGroup,
  fetchLatestBaileysVersion,
} from "@whiskeysockets/baileys";
import { Boom } from "@hapi/boom";
import qrcode from "qrcode-terminal";
import QRCode from "qrcode";
import { handleTextMessage, handleVoiceNote } from "../handlers/messageHandler.js";
import { handleIncomingCall } from "../handlers/callHandler.js";
import { updateOwnerActivity } from "../services/activityService.js";

let sock = null;
let lastQR = null;        // Simpan QR string terakhir
let waStatus = "disconnected"; // Status koneksi WhatsApp

/**
 * Inisialisasi koneksi WhatsApp via Baileys.
 * Session disimpan di folder ./auth_info_baileys agar tidak scan QR ulang.
 */
export async function startWhatsAppClient() {
  const { state, saveCreds } = await useMultiFileAuthState("auth_info_baileys");
  const { version } = await fetchLatestBaileysVersion();

  console.log(`[WhatsApp] Menggunakan Baileys versi WA: ${version.join(".")}`);

  sock = makeWASocket({
    version,
    auth: state,
    printQRInTerminal: false,
    browser: ["AI Assistant", "Chrome", "1.0.0"],
    syncFullHistory: false,
  });

  // ── Event: QR Code & Koneksi ────────────────────────────────────────────────
  sock.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      lastQR = qr;
      waStatus = "qr_pending";
      console.log("\n[WhatsApp] Scan QR code di bawah dengan WhatsApp kamu:\n");
      qrcode.generate(qr, { small: true });
      console.log("\n[WhatsApp] Atau buka browser: http://localhost:3000/qr\n");
    }

    if (connection === "close") {
      const statusCode = new Boom(lastDisconnect?.error)?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
      waStatus = "disconnected";
      console.log(`[WhatsApp] Koneksi terputus. Status: ${statusCode}`);
      if (shouldReconnect) {
        console.log("[WhatsApp] Mencoba reconnect...");
        await startWhatsAppClient();
      } else {
        console.log("[WhatsApp] Logged out. Hapus folder auth_info_baileys dan restart.");
      }
    }

    if (connection === "open") {
      lastQR = null;
      waStatus = "connected";
      console.log("[WhatsApp] ✅ Terhubung ke WhatsApp!");
    }
  });

  // ── Event: Simpan credentials ───────────────────────────────────────────────
  sock.ev.on("creds.update", saveCreds);

  // ── Event: Pesan masuk ──────────────────────────────────────────────────────
  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    // Hanya proses pesan baru, bukan history
    if (type !== "notify") return;

    for (const msg of messages) {
      // Abaikan pesan dari grup
      if (isJidGroup(msg.key.remoteJid)) continue;

      // Abaikan pesan kosong
      if (!msg.message) continue;

      // ── Deteksi aktivitas pemilik ─────────────────────────────────────────────
      // Kalau pesan ini dikirim oleh KAMU (pemilik), update timestamp aktivitas
      // Ini yang membuat AI tahu kamu masih aktif dan tidak perlu mengambil alih
      if (msg.key.fromMe) {
        updateOwnerActivity();
        continue; // Pesan dari kamu sendiri tidak perlu diproses AI
      }

      const phoneNumber = msg.key.remoteJid;
      const msgType = Object.keys(msg.message)[0];

      // ── Chat teks ───────────────────────────────────────────────────────────
      if (msgType === "conversation" || msgType === "extendedTextMessage") {
        const text =
          msg.message.conversation ||
          msg.message.extendedTextMessage?.text ||
          "";
        if (text.trim()) {
          await handleTextMessage(sock, phoneNumber, text.trim());
        }
      }

      // ── Voice note ──────────────────────────────────────────────────────────
      else if (msgType === "audioMessage") {
        const isVoiceNote = msg.message.audioMessage?.ptt === true;
        if (isVoiceNote) {
          await handleVoiceNote(sock, msg, phoneNumber);
        }
      }

      // Tipe lain (gambar, video, dokumen, dll) diabaikan
    }
  });

  // ── Event: Panggilan masuk ──────────────────────────────────────────────────
  sock.ev.on("call", async (calls) => {
    await handleIncomingCall(sock, calls);
  });

  return sock;
}

/**
 * Ambil instance socket yang aktif.
 */
export function getSocket() {
  return sock;
}

/**
 * Ambil QR code terakhir dalam bentuk base64 image.
 * Dipakai untuk endpoint /qr di browser.
 */
export async function getQRCodeImage() {
  if (!lastQR) return null;
  try {
    const qrImage = await QRCode.toDataURL(lastQR);
    return qrImage;
  } catch (err) {
    console.error("[WhatsApp] Gagal generate QR image:", err.message);
    return null;
  }
}

/**
 * Ambil status koneksi WhatsApp.
 */
export function getWAStatus() {
  return waStatus;
}
