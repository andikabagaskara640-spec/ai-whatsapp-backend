import { AccessToken, RoomServiceClient } from "livekit-server-sdk";
import { config } from "../config.js";
import { randomBytes } from "crypto";

/**
 * Generate nama room unik berdasarkan nomor telepon.
 * @param {string} phoneNumber
 * @returns {string}
 */
export function generateRoomName(phoneNumber) {
  const cleanNumber = phoneNumber.replace(/\D/g, "");
  const shortId = randomBytes(4).toString("hex");
  return `call-${cleanNumber}-${shortId}`;
}

/**
 * Buat LiveKit access token untuk AI agent.
 * @param {string} roomName
 * @param {string} identity
 * @returns {string} JWT token
 */
export function createAIToken(roomName, identity = "ai-agent") {
  const token = new AccessToken(config.LIVEKIT_API_KEY, config.LIVEKIT_API_SECRET, {
    identity,
    name: "AI Assistant",
  });
  token.addGrant({
    roomJoin: true,
    room: roomName,
    canPublish: true,
    canSubscribe: true,
  });
  return token.toJwt();
}

/**
 * Buat LiveKit access token untuk pengguna (caller).
 * @param {string} roomName
 * @param {string} phoneNumber
 * @returns {string} JWT token
 */
export function createUserToken(roomName, phoneNumber) {
  const cleanNumber = phoneNumber.replace(/\D/g, "");
  const token = new AccessToken(config.LIVEKIT_API_KEY, config.LIVEKIT_API_SECRET, {
    identity: `user-${cleanNumber}`,
    name: phoneNumber,
  });
  token.addGrant({
    roomJoin: true,
    room: roomName,
    canPublish: true,
    canSubscribe: true,
  });
  return token.toJwt();
}

/**
 * Hapus room LiveKit setelah panggilan selesai.
 * @param {string} roomName
 */
export async function deleteRoom(roomName) {
  try {
    const roomService = new RoomServiceClient(
      config.LIVEKIT_URL,
      config.LIVEKIT_API_KEY,
      config.LIVEKIT_API_SECRET
    );
    await roomService.deleteRoom(roomName);
    console.log(`[LiveKit] Room [${roomName}] dihapus.`);
  } catch (err) {
    console.warn(`[LiveKit] Gagal hapus room [${roomName}]:`, err.message);
  }
}

/**
 * List semua room aktif di LiveKit.
 * @returns {Promise<string[]>}
 */
export async function listActiveRooms() {
  try {
    const roomService = new RoomServiceClient(
      config.LIVEKIT_URL,
      config.LIVEKIT_API_KEY,
      config.LIVEKIT_API_SECRET
    );
    const rooms = await roomService.listRooms();
    return rooms.map((r) => r.name);
  } catch (err) {
    console.error("[LiveKit] Gagal list rooms:", err.message);
    return [];
  }
}
