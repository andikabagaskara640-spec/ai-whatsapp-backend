import { generateReply, transcribeAudio } from "../services/openaiService.js";
import { getConversationHistory, saveMessage } from "../services/memoryService.js";
import { isAIActive, AI_REPLY_DELAY_MS } from "../services/activityService.js";
import { sendVoiceNote } from "../services/ttsService.js";
import {
  enqueueMessage,
  getQueueSortedByAge,
  clearQueue,
  combineMessages,
  getIsProcessing,
  setIsProcessing,
} from "../services/queueService.js";

/**
 * Delay helper.
 */
function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Proses pesan teks masuk dari WhatsApp.
 *
 * Alur:
 * 1. Cek apakah AI boleh aktif (pemilik idle > 15 menit)
 * 2. Kalau tidak → abaikan
 * 3. Kalau ya → masukkan ke antrian
 * 4. Proses antrian dari yang paling lama menunggu (hingga 1 jam)
 *
 * @param {object} sock - Baileys socket
 * @param {string} phoneNumber - Nomor pengirim (format: 628xxx@s.whatsapp.net)
 * @param {string} text - Isi pesan
 */
export async function handleTextMessage(sock, phoneNumber, text) {
  const cleanNumber = phoneNumber.replace("@s.whatsapp.net", "");
  console.log(`[Message] Pesan masuk dari ${cleanNumber}: "${text.substring(0, 60)}"`);

  // ── Cek apakah AI boleh aktif ───────────────────────────────────────────────
  if (!isAIActive()) {
    console.log(`[Message] AI standby, pemilik masih aktif. Pesan dari ${cleanNumber} diabaikan.`);
    return;
  }

  // ── Masukkan pesan ke antrian ───────────────────────────────────────────────
  enqueueMessage(phoneNumber, text, "text");

  // ── Proses antrian (kalau belum ada yang proses) ────────────────────────────
  await processQueue(sock);
}

/**
 * Proses voice note masuk dari WhatsApp.
 * Download audio → Whisper STT → masuk antrian.
 *
 * @param {object} sock - Baileys socket
 * @param {object} msg - Raw message object dari Baileys
 * @param {string} phoneNumber - Nomor pengirim
 */
export async function handleVoiceNote(sock, msg, phoneNumber) {
  const cleanNumber = phoneNumber.replace("@s.whatsapp.net", "");
  console.log(`[Message] Voice note masuk dari ${cleanNumber}`);

  // Cek apakah AI boleh aktif
  if (!isAIActive()) {
    console.log(`[Message] AI standby. Voice note dari ${cleanNumber} diabaikan.`);
    return;
  }

  try {
    // ── Download audio ──────────────────────────────────────────────────────────
    const { downloadMediaMessage } = await import("@whiskeysockets/baileys");
    const audioBuffer = await downloadMediaMessage(msg, "buffer", {});

    if (!audioBuffer || audioBuffer.length === 0) {
      console.warn(`[Message] Audio buffer kosong dari ${cleanNumber}`);
      return;
    }

    // ── Transkripsi dengan Whisper ──────────────────────────────────────────────
    const transcribedText = await transcribeAudio(audioBuffer, "audio/ogg");
    if (!transcribedText || !transcribedText.trim()) {
      console.warn(`[Message] Transkripsi kosong dari ${cleanNumber}`);
      await sock.sendMessage(phoneNumber, {
        text: "Maaf, voice note kamu tidak bisa diproses. Coba kirim pesan teks ya.",
      });
      return;
    }

    console.log(`[Message] Transkripsi [${cleanNumber}]: "${transcribedText.substring(0, 80)}"`);

    // ── Masukkan ke antrian ─────────────────────────────────────────────────────
    enqueueMessage(phoneNumber, transcribedText, "voice_note");

    // ── Proses antrian ──────────────────────────────────────────────────────────
    await processQueue(sock);

  } catch (err) {
    console.error(`[Message] Error handle voice note [${cleanNumber}]:`, err.message);
    try {
      await sock.sendMessage(phoneNumber, {
        text: "Maaf, voice note kamu tidak bisa diproses. Coba kirim pesan teks ya.",
      });
    } catch (_) {}
  }
}

/**
 * Proses antrian pesan dari yang PALING LAMA menunggu ke yang terbaru.
 *
 * - Urutan: nomor yang sudah menunggu paling lama (hingga 1 jam) dibalas duluan
 * - Setiap balasan diberi jeda 20 detik agar terlihat natural
 * - Semua pesan dari satu nomor digabung jadi satu konteks sebelum dikirim ke AI
 *
 * @param {object} sock - Baileys socket
 */
async function processQueue(sock) {
  // Kalau sudah ada yang proses, tidak perlu jalankan lagi
  if (getIsProcessing()) {
    console.log("[Queue] Antrian sedang diproses, pesan baru akan ikut antrian.");
    return;
  }

  setIsProcessing(true);

  try {
    while (true) {
      // Cek lagi apakah AI masih boleh aktif
      if (!isAIActive()) {
        console.log("[Queue] Pemilik aktif kembali. Proses antrian dihentikan.");
        break;
      }

      // Ambil antrian diurutkan dari yang paling lama
      const queue = getQueueSortedByAge();

      if (queue.length === 0) {
        console.log("[Queue] Antrian kosong, selesai.");
        break;
      }

      // Ambil yang paling lama menunggu
      const { phoneNumber, messages, oldestAt } = queue[0];
      const cleanNumber = phoneNumber.replace("@s.whatsapp.net", "");
      const waitingMinutes = Math.floor((Date.now() - oldestAt) / 1000 / 60);

      console.log(`[Queue] Memproses pesan dari ${cleanNumber} (menunggu ${waitingMinutes} menit, ${messages.length} pesan)`);

      // Hapus dari antrian sebelum proses (hindari double proses)
      clearQueue(phoneNumber);

      // ── Delay 20 detik sebelum balas ─────────────────────────────────────────
      console.log(`[Queue] Menunggu 20 detik sebelum membalas ${cleanNumber}...`);
      await delay(AI_REPLY_DELAY_MS);

      // Cek ulang setelah delay
      if (!isAIActive()) {
        console.log(`[Queue] Pemilik aktif saat delay. AI batal membalas ${cleanNumber}.`);
        break;
      }

      // ── Gabungkan semua pesan dari nomor ini ──────────────────────────────────
      const combinedText = combineMessages(messages);

      try {
        // ── Ambil riwayat percakapan ────────────────────────────────────────────
        const history = await getConversationHistory(cleanNumber);

        // ── Generate jawaban AI ─────────────────────────────────────────────────
        const { reply, tokens } = await generateReply(combinedText, history);
        console.log(`[Queue] AI reply untuk ${cleanNumber} (${tokens} tokens): "${reply.substring(0, 60)}"`);

        // ── Simpan ke database ──────────────────────────────────────────────────
        await saveMessage(cleanNumber, "user", combinedText);
        await saveMessage(cleanNumber, "assistant", reply);

        // ── Kirim balasan teks ──────────────────────────────────────────────────
        await sock.sendMessage(phoneNumber, { text: reply });
        console.log(`[Queue] ✅ Balasan teks terkirim ke ${cleanNumber}`);

        // ── Kirim voice note TTS ────────────────────────────────────────────────
        try {
          await sendVoiceNote(sock, phoneNumber, reply);
        } catch (ttsErr) {
          console.warn(`[Queue] TTS gagal untuk ${cleanNumber}: ${ttsErr.message}`);
        }

      } catch (err) {
        console.error(`[Queue] Error membalas ${cleanNumber}:`, err.message);
        try {
          await sock.sendMessage(phoneNumber, {
            text: "Maaf, ada gangguan sementara. Silakan coba lagi sebentar.",
          });
        } catch (_) {}
      }
    }
  } finally {
    setIsProcessing(false);
  }
}
