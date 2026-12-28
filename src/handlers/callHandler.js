import {
  generateRoomName,
  createAIToken,
  deleteRoom,
} from "../services/livekitService.js";
import { saveCallSummary } from "../services/memoryService.js";
import { sendVoiceNote } from "../services/ttsService.js";
import { randomBytes } from "crypto";

// In-memory store sesi panggilan aktif
const activeCalls = new Map();

/**
 * Panggilan masuk dari WhatsApp.
 *
 * Alur:
 * 1. Tolak panggilan (Baileys tidak bisa menerima voice call WA)
 * 2. Kirim pesan teks pemberitahuan
 * 3. Kirim voice note TTS sebagai "sapaan" dari AI
 * 4. Simpan log ke Supabase
 *
 * @param {object} sock - Baileys socket
 * @param {Array} calls - Array call objects dari Baileys
 */
export async function handleIncomingCall(sock, calls) {
  for (const call of calls) {
    const phoneNumber = call.from;
    const cleanNumber = phoneNumber.replace("@s.whatsapp.net", "");
    const callId = call.id || randomBytes(8).toString("hex");

    console.log(`[Call] Panggilan masuk dari ${cleanNumber}, id: ${callId}`);

    try {
      // ── Tolak panggilan ─────────────────────────────────────────────────────
      await sock.rejectCall(call.id, call.from);
      console.log(`[Call] Panggilan dari ${cleanNumber} ditolak.`);

      // ── Buat room LiveKit ───────────────────────────────────────────────────
      const roomName = generateRoomName(cleanNumber);
      createAIToken(roomName);

      // Simpan sesi
      activeCalls.set(callId, {
        callId,
        phoneNumber: cleanNumber,
        roomName,
        startedAt: new Date(),
      });

      // ── Kirim pesan teks pemberitahuan ──────────────────────────────────────
      const pesanTeks =
        `Halo! 👋 Maaf, saya sedang tidak bisa menerima panggilan sekarang.\n\n` +
        `Saya adalah asisten AI yang menjawab sementara. Silakan kirim pesan teks atau voice note dan saya akan membantu sebaik mungkin. 😊\n\n` +
        `Pemilik nomor akan menghubungi kembali secepatnya.`;

      await sock.sendMessage(phoneNumber, { text: pesanTeks });
      console.log(`[Call] Pesan teks terkirim ke ${cleanNumber}`);

      // ── Kirim voice note TTS sebagai sapaan ─────────────────────────────────
      // Teks yang akan diucapkan AI via TTS
      const pesanSuara =
        `Halo! Maaf, saya sedang tidak bisa menerima panggilan. ` +
        `Silakan kirim pesan dan saya akan segera membalasnya.`;

      try {
        await sendVoiceNote(sock, phoneNumber, pesanSuara);
        console.log(`[Call] Voice note TTS terkirim ke ${cleanNumber}`);
      } catch (ttsErr) {
        // Kalau TTS gagal, pesan teks sudah cukup
        console.warn(`[Call] TTS gagal untuk ${cleanNumber}: ${ttsErr.message}`);
      }

      // ── Simpan log ke Supabase ──────────────────────────────────────────────
      await saveCallSummary(
        callId,
        cleanNumber,
        roomName,
        "Panggilan masuk ditolak. AI mengirim pesan teks + voice note pemberitahuan."
      );

    } catch (err) {
      console.error(`[Call] Error handle call [${cleanNumber}]:`, err.message);
    }
  }
}

/**
 * Ambil semua panggilan aktif (untuk endpoint monitoring).
 */
export function getActiveCalls() {
  return Array.from(activeCalls.values());
}
