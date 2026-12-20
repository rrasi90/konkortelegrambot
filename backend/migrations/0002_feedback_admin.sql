-- 0002 — Feedback inbox, admin console settings, Telegram message archive.
-- Additive migration: keeps all existing data and constraints intact.

-- Expand content_reports status vocabulary to match the feedback workflow.
ALTER TABLE content_reports DROP CONSTRAINT IF EXISTS content_reports_status_check;
ALTER TABLE content_reports ADD CONSTRAINT content_reports_status_check
    CHECK (status IN (
        'new', 'triaged', 'open', 'pending', 'in_progress',
        'waiting_for_user', 'answered', 'resolved', 'closed', 'rejected'
    ));

-- Feedback threads created from the Mini App ("اعلام مشکل" and "پیام به ادمین").
CREATE TABLE IF NOT EXISTS feedback_threads (
    id UUID PRIMARY KEY,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    telegram_user_id BIGINT,
    chat_id BIGINT,
    category TEXT NOT NULL DEFAULT 'general' CHECK (category IN (
        'general', 'question_report', 'content_issue', 'technical', 'suggestion'
    )),
    severity TEXT NOT NULL DEFAULT 'normal' CHECK (severity IN ('low', 'normal', 'high', 'critical')),
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN (
        'new', 'triaged', 'open', 'pending', 'in_progress',
        'waiting_for_user', 'answered', 'resolved', 'closed', 'rejected'
    )),
    body TEXT NOT NULL DEFAULT '',
    related_entity_type TEXT,
    related_entity_id TEXT,
    assignee TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_feedback_threads_status
    ON feedback_threads(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_feedback_threads_user
    ON feedback_threads(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS feedback_messages (
    id UUID PRIMARY KEY,
    thread_id UUID NOT NULL REFERENCES feedback_threads(id) ON DELETE CASCADE,
    author_kind TEXT NOT NULL CHECK (author_kind IN ('user', 'admin')),
    author_id TEXT,
    body TEXT NOT NULL,
    is_internal_note BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_feedback_messages_thread
    ON feedback_messages(thread_id, created_at ASC);

-- Full archive of inbound Telegram webhook messages (text, sender and raw update).
CREATE TABLE IF NOT EXISTS telegram_messages (
    id BIGSERIAL PRIMARY KEY,
    update_id BIGINT NOT NULL,
    message_id BIGINT,
    chat_id BIGINT,
    sender_telegram_id BIGINT,
    sender_username TEXT,
    sender_name TEXT,
    kind TEXT NOT NULL DEFAULT 'message' CHECK (kind IN ('message', 'edited_message', 'other')),
    text TEXT NOT NULL DEFAULT '',
    raw_update JSONB NOT NULL DEFAULT '{}'::jsonb,
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_telegram_messages_chat
    ON telegram_messages(chat_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_telegram_messages_received
    ON telegram_messages(received_at DESC);

-- Operator-tunable application settings (welcome text, default daily goals).
CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by TEXT
);

INSERT INTO app_settings (key, value) VALUES
    ('welcome_message', to_jsonb('به ربات آموزش کنکور مدیریت خوش آمدید. برای شروع مطالعه، تست‌زنی و مرور فلش‌کارت‌ها دکمهٔ زیر را بزنید.'::text)),
    ('default_daily_goal_questions', to_jsonb(20)),
    ('default_daily_goal_cards', to_jsonb(15))
ON CONFLICT (key) DO NOTHING;

-- Per-user daily reminder preference (previously only in the Worker/Supabase layer).
ALTER TABLE user_settings
    ADD COLUMN IF NOT EXISTS reminder_pref JSONB NOT NULL DEFAULT '{}'::jsonb;
