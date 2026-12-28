/**
 * Queue Service
 *
 * Mengatur antrian pesan yang masuk saat AI aktif.
 * Pesan diproses dari yang TERLAMA menunggu (paling lama 1 jam) ke yang terbaru.
 *
 * Alur:
 * 1. Pesan masuk → masuk ke antrian dengan timestamp
 * 2. AI memproses antrian dari yang paling lama dulu
 * 3. Pesan yang sudah menunggu lebih dari 1 jam diprioritaskan paling atas
 * 4. Pesan yang sudah lebih dari 2 jam dianggap kadaluarsa dan dibuang
 */

// Maksimal umur pesan dalam antrian: 2 jam
// Pesan lebih tua dari ini tidak relevan lagi untuk dibalas
const MAX_AGE_MS = 2 * 60 * 60 * 1000;

// Antrian pesan: Map<phoneNumber, Array<{text, receivedAt, msgType}>>
// Satu nomor bisa punya banyak pesan yang menunggu
const messageQueue = new Map();

// Status apakah queue sedang diproses
let isProcessing = false;

/**
 * Tambah pesan ke antrian.
 *
 * @param {string} phoneNumber - Nomor pengirim
 * @param {string} text - Isi pesan
 * @param {string} msgType - "text" atau "voice_note"
 */
export function enqueueMessage(phoneNumber, text, msgType = "text") {
  if (!messageQueue.has(phoneNumber)) {
    messageQueue.set(phoneNumber, []);
  }

  messageQueue.get(phoneNumber).push({
    text,
    msgType,
    receivedAt: Date.now(),
  });

  const cleanNumber = phoneNumber.replace("@s.whatsapp.net", "");
  console.log(`[Queue] Pesan dari ${cleanNumber} masuk antrian. Total antrian nomor ini: ${messageQueue.get(phoneNumber).length}`);
}

/**
 * Ambil semua nomor yang punya pesan menunggu,
 * diurutkan dari yang PALING LAMA menunggu ke yang terbaru.
 *
 * "Paling lama menunggu" diukur dari pesan PERTAMA yang masuk dari nomor tersebut.
 *
 * @returns {Array<{phoneNumber, messages, oldestAt}>}
 */
export function getQueueSortedByAge() {
  const now = Date.now();
  const result = [];

  for (const [phoneNumber, messages] of messageQueue.entries()) {
    // Buang pesan yang sudah kadaluarsa (> 2 jam)
    const freshMessages = messages.filter(
      (m) => now - m.receivedAt < MAX_AGE_MS
    );

    if (freshMessages.length === 0) {
      messageQueue.delete(phoneNumber);
      continue;
    }

    // Update dengan pesan yang masih fresh
    messageQueue.set(phoneNumber, freshMessages);

    // Ambil timestamp pesan tertua dari nomor ini
    const oldestAt = Math.min(...freshMessages.map((m) => m.receivedAt));

    result.push({
      phoneNumber,
      messages: freshMessages,
      oldestAt,
    });
  }

  // Urutkan: yang paling lama menunggu (oldestAt terkecil) di depan
  result.sort((a, b) => a.oldestAt - b.oldestAt);

  return result;
}

/**
 * Hapus semua pesan dari nomor tertentu setelah diproses.
 *
 * @param {string} phoneNumber
 */
export function clearQueue(phoneNumber) {
  messageQueue.delete(phoneNumber);
}

/**
 * Ambil semua pesan dari satu nomor sebagai teks gabungan.
 * Kalau ada banyak pesan yang belum dibalas, digabung jadi satu konteks.
 *
 * @param {Array} messages
 * @returns {string}
 */
export function combineMessages(messages) {
  if (messages.length === 1) return messages[0].text;

  // Gabungkan semua pesan dengan nomor urut
  return messages
    .map((m, i) => `[Pesan ${i + 1}]: ${m.text}`)
    .join("\n");
}

/**
 * Cek apakah queue sedang diproses.
 */
export function getIsProcessing() {
  return isProcessing;
}

/**
 * Set status processing.
 */
export function setIsProcessing(value) {
  isProcessing = value;
}

/**
 * Ambil total pesan dalam antrian (untuk monitoring).
 */
export function getQueueStats() {
  let totalMessages = 0;
  const perNumber = [];

  for (const [phoneNumber, messages] of messageQueue.entries()) {
    totalMessages += messages.length;
    const cleanNumber = phoneNumber.replace("@s.whatsapp.net", "");
    const oldestAt = Math.min(...messages.map((m) => m.receivedAt));
    const waitingMinutes = Math.floor((Date.now() - oldestAt) / 1000 / 60);

    perNumber.push({
      phoneNumber: cleanNumber,
      messageCount: messages.length,
      waitingMinutes,
    });
  }

  // Urutkan dari yang paling lama menunggu
  perNumber.sort((a, b) => b.waitingMinutes - a.waitingMinutes);

  return {
    totalNumbers: messageQueue.size,
    totalMessages,
    queue: perNumber,
  };
}
