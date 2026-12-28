-- ── Tabel riwayat percakapan (chat + voice note) ─────────────────────────────
CREATE TABLE IF NOT EXISTS conversations (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_number TEXT NOT NULL,
    role         TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content      TEXT NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_conversations_phone
    ON conversations (phone_number, created_at DESC);

-- ── Tabel sesi panggilan suara ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS call_sessions (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    call_id      TEXT UNIQUE NOT NULL,
    phone_number TEXT NOT NULL,
    room_name    TEXT NOT NULL,
    status       TEXT NOT NULL CHECK (status IN ('active', 'ended')),
    summary      TEXT,
    started_at   TIMESTAMPTZ DEFAULT NOW(),
    ended_at     TIMESTAMPTZ,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_call_sessions_phone
    ON call_sessions (phone_number, created_at DESC);

-- ── Row Level Security ────────────────────────────────────────────────────────
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE call_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role full access - conversations"
    ON conversations FOR ALL
    USING (auth.role() = 'service_role');

CREATE POLICY "Service role full access - call_sessions"
    ON call_sessions FOR ALL
    USING (auth.role() = 'service_role');
