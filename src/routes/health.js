import { Router } from "express";
import supabase from "../services/supabaseClient.js";
import { listActiveRooms } from "../services/livekitService.js";
import { getSocket, getQRCodeImage, getWAStatus } from "../whatsapp/client.js";
import { getActiveCalls } from "../handlers/callHandler.js";
import { getOwnerActivityStatus, resetOwnerActivity } from "../services/activityService.js";
import { getQueueStats } from "../services/queueService.js";

const router = Router();

// ── GET /health ───────────────────────────────────────────────────────────────
router.get("/", (req, res) => {
  res.json({
    status: "ok",
    app: "AI WhatsApp Backend",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
  });
});

// ── GET /health/full ──────────────────────────────────────────────────────────
router.get("/full", async (req, res) => {
  const results = {
    app: "ok",
    whatsapp: "unknown",
    supabase: "unknown",
    livekit: "unknown",
  };

  const sock = getSocket();
  results.whatsapp = sock ? "ok (connected)" : "disconnected";

  try {
    const { error } = await supabase.from("conversations").select("id").limit(1);
    results.supabase = error ? `error: ${error.message}` : "ok";
  } catch (err) {
    results.supabase = `error: ${err.message}`;
  }

  try {
    const rooms = await listActiveRooms();
    results.livekit = `ok (${rooms.length} active rooms)`;
  } catch (err) {
    results.livekit = `error: ${err.message}`;
  }

  const allOk = Object.values(results).every((v) => v.startsWith("ok"));
  res.json({
    status: allOk ? "ok" : "degraded",
    services: results,
    active_calls: getActiveCalls().length,
  });
});

// ── GET /qr ───────────────────────────────────────────────────────────────────
// Buka endpoint ini di browser untuk scan QR WhatsApp
// Berguna saat deploy di cloud (Render, dll) yang tidak punya terminal
router.get("/qr", async (req, res) => {
  const status = getWAStatus();

  if (status === "connected") {
    return res.send(`
      <html>
        <body style="font-family:sans-serif;text-align:center;padding:50px;background:#111;color:#fff">
          <h2>✅ WhatsApp Sudah Terhubung</h2>
          <p>Bot WhatsApp sedang aktif dan siap membalas pesan.</p>
        </body>
      </html>
    `);
  }

  const qrImage = await getQRCodeImage();

  if (!qrImage) {
    return res.send(`
      <html>
        <meta http-equiv="refresh" content="3">
        <body style="font-family:sans-serif;text-align:center;padding:50px;background:#111;color:#fff">
          <h2>⏳ Menunggu QR Code...</h2>
          <p>Halaman ini akan refresh otomatis setiap 3 detik.</p>
        </body>
      </html>
    `);
  }

  res.send(`
    <html>
      <meta http-equiv="refresh" content="30">
      <body style="font-family:sans-serif;text-align:center;padding:50px;background:#111;color:#fff">
        <h2>📱 Scan QR Code WhatsApp</h2>
        <p>Buka WhatsApp → Perangkat Tertaut → Tautkan Perangkat → Scan QR ini</p>
        <img src="${qrImage}" style="width:300px;height:300px;border:4px solid #fff;border-radius:12px" />
        <p style="color:#aaa;font-size:13px">QR code expired dalam 60 detik. Halaman refresh otomatis setiap 30 detik.</p>
      </body>
    </html>
  `);
});

// ── GET /health/queue ─────────────────────────────────────────────────────────
router.get("/queue", (req, res) => {
  const stats = getQueueStats();
  res.json(stats);
});

// ── GET /health/ai-status ─────────────────────────────────────────────────────
router.get("/ai-status", (req, res) => {
  const status = getOwnerActivityStatus();
  res.json(status);
});

// ── POST /health/reset-activity ───────────────────────────────────────────────
router.post("/reset-activity", (req, res) => {
  resetOwnerActivity();
  res.json({
    success: true,
    message: "Status aktivitas pemilik di-reset. AI aktif kembali.",
  });
});

export default router;
