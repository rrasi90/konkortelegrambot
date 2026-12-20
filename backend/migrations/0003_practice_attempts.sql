-- Practice attempt tickets for server-authoritative grading.
-- Mirrors the client contract: /api/practice/attempts issues a ticket,
-- /api/practice/answer consumes it exactly once (idempotent replay allowed).

CREATE TABLE IF NOT EXISTS practice_attempts (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    question_id TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
    consumed_at TIMESTAMPTZ,
    selected_option INTEGER,
    is_correct BOOLEAN
);

CREATE INDEX IF NOT EXISTS idx_practice_attempts_user_question
    ON practice_attempts(user_id, question_id, created_at DESC);
