/**
 * Activity Service
 *
 * Melacak kapan terakhir kali KAMU (pemilik nomor) membalas pesan.
 * AI hanya aktif jika kamu tidak membalas selama lebih dari IDLE_THRESHOLD_MS.
 *
 * Cara kerja:
 * - Setiap kali kamu kirim pesan (msg.key.fromMe = true), waktu terakhir aktif diupdate.
 * - Setiap pesan masuk dicek: apakah sudah lebih dari 30 menit sejak kamu terakhir aktif?
 * - Kalau ya → AI balas. Kalau tidak → AI diam, kamu yang balas sendiri.
 */

// Waktu idle sebelum AI aktif: 15 menit dalam milidetik
const IDLE_THRESHOLD_MS = 15 * 60 * 1000;

// Delay sebelum AI kirim balasan: 20 detik dalam milidetik
export const AI_REPLY_DELAY_MS = 20 * 1000;

// Timestamp terakhir kamu aktif membalas pesan
let lastOwnerActivityAt = null;

/**
 * Panggil ini setiap kali kamu (pemilik) mengirim pesan.
 * Ini otomatis dipanggil dari client.js saat mendeteksi msg.key.fromMe = true.
 */
export function updateOwnerActivity() {
  lastOwnerActivityAt = Date.now();
  console.log(`[Activity] Pemilik aktif pada ${new Date().toLocaleTimeString("id-ID")}`);
}

/**
 * Cek apakah AI boleh membalas pesan sekarang.
 * AI boleh balas jika:
 * - Kamu belum pernah aktif sama sekali (baru pertama kali pakai), ATAU
 * - Sudah lebih dari 30 menit sejak kamu terakhir aktif
 *
 * @returns {boolean}
 */
export function isAIActive() {
  // Kalau kamu belum pernah balas sama sekali, AI langsung aktif
  if (lastOwnerActivityAt === null) {
    console.log("[Activity] Pemilik belum pernah aktif, AI langsung aktif.");
    return true;
  }

  const idleDuration = Date.now() - lastOwnerActivityAt;
  const idleMinutes = Math.floor(idleDuration / 1000 / 60);

  if (idleDuration >= IDLE_THRESHOLD_MS) {
    console.log(`[Activity] Pemilik sudah idle ${idleMinutes} menit → AI aktif.`);
    return true;
  } else {
    const sisaMenit = Math.ceil((IDLE_THRESHOLD_MS - idleDuration) / 1000 / 60);
    console.log(`[Activity] Pemilik masih aktif (idle ${idleMinutes} menit) → AI diam. Sisa ${sisaMenit} menit lagi.`);
    return false;
  }
}

/**
 * Ambil status aktivitas pemilik (untuk endpoint monitoring).
 * @returns {object}
 */
export function getOwnerActivityStatus() {
  if (lastOwnerActivityAt === null) {
    return {
      lastActiveAt: null,
      idleMinutes: null,
      aiActive: true,
      message: "Pemilik belum pernah aktif, AI aktif.",
    };
  }

  const idleDuration = Date.now() - lastOwnerActivityAt;
  const idleMinutes = Math.floor(idleDuration / 1000 / 60);
  const aiActive = idleDuration >= IDLE_THRESHOLD_MS;

  return {
    lastActiveAt: new Date(lastOwnerActivityAt).toISOString(),
    idleMinutes,
    aiActive,
    message: aiActive
      ? `Pemilik idle ${idleMinutes} menit, AI sedang aktif.`
      : `Pemilik aktif ${idleMinutes} menit lalu, AI standby.`,
  };
}

/**
 * Reset status aktivitas (untuk testing via Postman).
 * Setelah di-reset, AI akan langsung aktif kembali.
 */
export function resetOwnerActivity() {
  lastOwnerActivityAt = null;
  console.log("[Activity] Status aktivitas pemilik di-reset. AI aktif kembali.");
}
