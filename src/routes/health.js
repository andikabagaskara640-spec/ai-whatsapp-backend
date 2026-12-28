import { Router } from "express";
import supabase from "../services/supabaseClient.js";
import { listActiveRooms } from "../services/livekitService.js";
import { getSocket } from "../whatsapp/client.js";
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

  // Cek WhatsApp
  const sock = getSocket();
  results.whatsapp = sock ? "ok (connected)" : "disconnected";

  // Cek Supabase
  try {
    const { error } = await supabase
      .from("conversations")
      .select("id")
      .limit(1);
    results.supabase = error ? `error: ${error.message}` : "ok";
  } catch (err) {
    results.supabase = `error: ${err.message}`;
  }

  // Cek LiveKit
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
// Gunakan endpoint ini di Postman untuk reset aktivitas pemilik
// sehingga AI langsung aktif kembali tanpa perlu tunggu 30 menit
router.post("/reset-activity", (req, res) => {
  resetOwnerActivity();
  res.json({
    success: true,
    message: "Status aktivitas pemilik di-reset. AI aktif kembali.",
  });
});

export default router;
