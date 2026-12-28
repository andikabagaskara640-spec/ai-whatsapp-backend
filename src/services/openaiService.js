import OpenAI from "openai";
import { config } from "../config.js";
import fs from "fs";
import path from "path";
import os from "os";

const openai = new OpenAI({ apiKey: config.OPENAI_API_KEY });

/**
 * Generate balasan AI berdasarkan pesan dan riwayat percakapan.
 * @param {string} message - Pesan terbaru dari pengguna
 * @param {Array<{role: string, content: string}>} history - Riwayat percakapan
 * @returns {Promise<{reply: string, tokens: number}>}
 */
export async function generateReply(message, history = []) {
  const messages = [
    { role: "system", content: config.AI_SYSTEM_PROMPT },
    ...history,
    { role: "user", content: message },
  ];

  try {
    const response = await openai.chat.completions.create({
      model: config.OPENAI_MODEL,
      messages,
      temperature: 0.7,
      max_tokens: 512,
    });

    const reply = response.choices[0].message.content.trim();
    const tokens = response.usage?.total_tokens || 0;
    return { reply, tokens };
  } catch (err) {
    console.error("[OpenAI] generateReply error:", err.message);
    throw err;
  }
}

/**
 * Transkripsi audio menggunakan OpenAI Whisper.
 * @param {Buffer} audioBuffer - Buffer audio
 * @param {string} mimeType - MIME type audio
 * @returns {Promise<string>} Teks hasil transkripsi
 */
export async function transcribeAudio(audioBuffer, mimeType = "audio/ogg") {
  const extMap = {
    "audio/ogg": ".ogg",
    "audio/mpeg": ".mp3",
    "audio/mp4": ".mp4",
    "audio/wav": ".wav",
    "audio/webm": ".webm",
  };
  const ext = extMap[mimeType] || ".ogg";
  const tmpPath = path.join(os.tmpdir(), `whisper_${Date.now()}${ext}`);

  try {
    fs.writeFileSync(tmpPath, audioBuffer);
    const transcript = await openai.audio.transcriptions.create({
      model: config.OPENAI_STT_MODEL,
      file: fs.createReadStream(tmpPath),
      language: "id",
    });
    return transcript.text;
  } catch (err) {
    console.error("[OpenAI] transcribeAudio error:", err.message);
    throw err;
  } finally {
    if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
  }
}

/**
 * Ubah teks menjadi audio menggunakan OpenAI TTS.
 * @param {string} text
 * @returns {Promise<Buffer>} Buffer audio MP3
 */
export async function textToSpeechOpenAI(text) {
  try {
    const response = await openai.audio.speech.create({
      model: config.OPENAI_TTS_MODEL,
      voice: config.OPENAI_TTS_VOICE,
      input: text,
      response_format: "mp3",
    });
    const buffer = Buffer.from(await response.arrayBuffer());
    return buffer;
  } catch (err) {
    console.error("[OpenAI] TTS error:", err.message);
    throw err;
  }
}

/**
 * Ubah teks menjadi audio menggunakan ElevenLabs.
 * @param {string} text
 * @returns {Promise<Buffer>} Buffer audio MP3
 */
export async function textToSpeechElevenLabs(text) {
  const { default: axios } = await import("axios");
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${config.ELEVENLABS_VOICE_ID}`;

  try {
    const response = await axios.post(
      url,
      {
        text,
        model_id: "eleven_multilingual_v2",
        voice_settings: { stability: 0.5, similarity_boost: 0.75 },
      },
      {
        headers: {
          "xi-api-key": config.ELEVENLABS_API_KEY,
          "Content-Type": "application/json",
        },
        responseType: "arraybuffer",
        timeout: 30000,
      }
    );
    return Buffer.from(response.data);
  } catch (err) {
    console.error("[ElevenLabs] TTS error:", err.message);
    throw err;
  }
}

/**
 * Router TTS: pilih OpenAI atau ElevenLabs berdasarkan config.
 * @param {string} text
 * @returns {Promise<Buffer>}
 */
export async function getTTSAudio(text) {
  if (config.USE_ELEVENLABS && config.ELEVENLABS_API_KEY) {
    return textToSpeechElevenLabs(text);
  }
  return textToSpeechOpenAI(text);
}
