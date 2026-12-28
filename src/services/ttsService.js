/**
 * TTS Service
 *
 * Mengubah teks menjadi audio lalu mengirimkannya sebagai voice note WhatsApp.
 * Format audio yang dikirim: OGG/Opus (format native WhatsApp voice note).
 *
 * Alur:
 * 1. Generate audio MP3 dari OpenAI TTS atau ElevenLabs
 * 2. Convert MP3 → OGG/Opus menggunakan ffmpeg
 * 3. Kirim sebagai voice note WhatsApp via Baileys
 */

import { getTTSAudio } from "./openaiService.js";
import ffmpeg from "fluent-ffmpeg";
import ffmpegStatic from "ffmpeg-static";
import fs from "fs";
import path from "path";
import os from "os";

// Set path ffmpeg dari ffmpeg-static (kompatibel Windows & Linux)
ffmpeg.setFfmpegPath(ffmpegStatic);

/**
 * Convert buffer MP3 menjadi buffer OGG/Opus.
 * WhatsApp hanya menerima voice note dalam format OGG dengan codec Opus.
 *
 * @param {Buffer} mp3Buffer
 * @returns {Promise<Buffer>} OGG buffer
 */
async function convertMp3ToOgg(mp3Buffer) {
  const tmpMp3 = path.join(os.tmpdir(), `tts_${Date.now()}.mp3`);
  const tmpOgg = path.join(os.tmpdir(), `tts_${Date.now()}.ogg`);

  try {
    // Tulis MP3 ke file sementara
    fs.writeFileSync(tmpMp3, mp3Buffer);

    // Convert menggunakan ffmpeg
    await new Promise((resolve, reject) => {
      ffmpeg(tmpMp3)
        .audioCodec("libopus")
        .audioChannels(1)
        .audioFrequency(48000)
        .format("ogg")
        .on("end", resolve)
        .on("error", reject)
        .save(tmpOgg);
    });

    // Baca hasil convert
    const oggBuffer = fs.readFileSync(tmpOgg);
    return oggBuffer;

  } finally {
    // Bersihkan file sementara
    if (fs.existsSync(tmpMp3)) fs.unlinkSync(tmpMp3);
    if (fs.existsSync(tmpOgg)) fs.unlinkSync(tmpOgg);
  }
}

/**
 * Generate voice note dari teks lalu kirim ke WhatsApp.
 *
 * @param {object} sock - Baileys socket
 * @param {string} phoneNumber - Nomor tujuan (format: 628xxx@s.whatsapp.net)
 * @param {string} text - Teks yang akan diubah jadi suara
 */
export async function sendVoiceNote(sock, phoneNumber, text) {
  const cleanNumber = phoneNumber.replace("@s.whatsapp.net", "");

  try {
    console.log(`[TTS] Generating voice note untuk ${cleanNumber}...`);

    // Generate audio dari TTS
    const mp3Buffer = await getTTSAudio(text);

    // Convert ke OGG/Opus untuk WhatsApp
    const oggBuffer = await convertMp3ToOgg(mp3Buffer);

    // Kirim sebagai voice note WhatsApp
    await sock.sendMessage(phoneNumber, {
      audio: oggBuffer,
      mimetype: "audio/ogg; codecs=opus",
      ptt: true, // ptt = push to talk = voice note
    });

    console.log(`[TTS] ✅ Voice note terkirim ke ${cleanNumber}`);

  } catch (err) {
    console.error(`[TTS] Error generate/kirim voice note [${cleanNumber}]:`, err.message);
    throw err;
  }
}
