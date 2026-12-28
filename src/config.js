import dotenv from "dotenv";
dotenv.config();

export const config = {
  // ── App ────────────────────────────────────────────────────────────────────
  PORT: process.env.PORT || 3000,
  NODE_ENV: process.env.NODE_ENV || "development",

  // ── OpenAI ─────────────────────────────────────────────────────────────────
  OPENAI_API_KEY: process.env.OPENAI_API_KEY,
  OPENAI_MODEL: process.env.OPENAI_MODEL || "gpt-4o",
  OPENAI_STT_MODEL: process.env.OPENAI_STT_MODEL || "whisper-1",
  OPENAI_TTS_MODEL: process.env.OPENAI_TTS_MODEL || "tts-1",
  OPENAI_TTS_VOICE: process.env.OPENAI_TTS_VOICE || "alloy",

  // ── ElevenLabs ─────────────────────────────────────────────────────────────
  USE_ELEVENLABS: process.env.USE_ELEVENLABS === "true",
  ELEVENLABS_API_KEY: process.env.ELEVENLABS_API_KEY || "",
  ELEVENLABS_VOICE_ID: process.env.ELEVENLABS_VOICE_ID || "",

  // ── Supabase ───────────────────────────────────────────────────────────────
  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  CONVERSATION_HISTORY_LIMIT: parseInt(process.env.CONVERSATION_HISTORY_LIMIT || "20"),

  // ── LiveKit ────────────────────────────────────────────────────────────────
  LIVEKIT_URL: process.env.LIVEKIT_URL,
  LIVEKIT_API_KEY: process.env.LIVEKIT_API_KEY,
  LIVEKIT_API_SECRET: process.env.LIVEKIT_API_SECRET,

  // ── AI Persona ─────────────────────────────────────────────────────────────
  AI_SYSTEM_PROMPT:
    process.env.AI_SYSTEM_PROMPT ||
    "Kamu adalah asisten pribadi yang membalas pesan WhatsApp atas nama pemilik nomor ini. " +
    "Jawab dengan ramah, singkat, dan natural seperti orang sungguhan. " +
    "Jika ada pertanyaan yang tidak bisa kamu jawab, sampaikan bahwa pemilik akan menghubungi kembali.",
};

// Validasi env wajib ada saat startup
const REQUIRED_KEYS = [
  "OPENAI_API_KEY",
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "LIVEKIT_URL",
  "LIVEKIT_API_KEY",
  "LIVEKIT_API_SECRET",
];

export function validateConfig() {
  const missing = REQUIRED_KEYS.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    console.error(`[Config] ENV yang belum diisi: ${missing.join(", ")}`);
    process.exit(1);
  }
  console.log("[Config] Semua environment variable OK.");
}
