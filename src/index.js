import express from "express";
import { config, validateConfig } from "./config.js";
import { startWhatsAppClient } from "./whatsapp/client.js";
import healthRouter from "./routes/health.js";

// Validasi semua env variable wajib ada
validateConfig();

const app = express();
app.use(express.json());

// ── Routes ────────────────────────────────────────────────────────────────────
app.use("/health", healthRouter);

app.get("/", (req, res) => {
  res.json({
    app: "AI WhatsApp Backend",
    version: "1.0.0",
    docs: "Gunakan Postman untuk test endpoint.",
  });
});

// ── Start Server ──────────────────────────────────────────────────────────────
app.listen(config.PORT, () => {
  console.log(`[Server] Berjalan di http://localhost:${config.PORT}`);
});

// ── Start WhatsApp Client ─────────────────────────────────────────────────────
startWhatsAppClient().catch((err) => {
  console.error("[WhatsApp] Gagal start client:", err.message);
  process.exit(1);
});
