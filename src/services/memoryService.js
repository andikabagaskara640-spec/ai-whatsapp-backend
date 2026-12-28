import supabase from "./supabaseClient.js";
import { config } from "../config.js";

/**
 * Ambil riwayat percakapan terakhir berdasarkan nomor telepon.
 * @param {string} phoneNumber
 * @returns {Array<{role: string, content: string}>}
 */
export async function getConversationHistory(phoneNumber) {
  try {
    const { data, error } = await supabase
      .from("conversations")
      .select("role, content, created_at")
      .eq("phone_number", phoneNumber)
      .order("created_at", { ascending: false })
      .limit(config.CONVERSATION_HISTORY_LIMIT);

    if (error) throw error;

    // Balik urutan: dari lama ke baru
    return data.reverse().map(({ role, content }) => ({ role, content }));
  } catch (err) {
    console.error(`[Memory] Gagal ambil riwayat [${phoneNumber}]:`, err.message);
    return [];
  }
}

/**
 * Simpan satu pesan ke Supabase.
 * @param {string} phoneNumber
 * @param {"user"|"assistant"} role
 * @param {string} content
 */
export async function saveMessage(phoneNumber, role, content) {
  try {
    const { error } = await supabase.from("conversations").insert({
      phone_number: phoneNumber,
      role,
      content,
    });
    if (error) throw error;
  } catch (err) {
    console.error(`[Memory] Gagal simpan pesan [${phoneNumber}]:`, err.message);
  }
}

/**
 * Simpan ringkasan percakapan panggilan suara.
 * @param {string} callId
 * @param {string} phoneNumber
 * @param {string} roomName
 * @param {string} summary
 */
export async function saveCallSummary(callId, phoneNumber, roomName, summary) {
  try {
    const { error } = await supabase.from("call_sessions").upsert({
      call_id: callId,
      phone_number: phoneNumber,
      room_name: roomName,
      summary,
      status: "ended",
    });
    if (error) throw error;
  } catch (err) {
    console.error(`[Memory] Gagal simpan ringkasan panggilan [${callId}]:`, err.message);
  }
}
