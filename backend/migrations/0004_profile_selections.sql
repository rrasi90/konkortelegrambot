-- 0004 — Exam selection, learner course selections and exam simulation read models.
-- Additive: mirrors the Supabase tables the Mini App already calls.

CREATE TABLE IF NOT EXISTS exam_selections (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    exam_year INTEGER NOT NULL CHECK (exam_year BETWEEN 1390 AND 1420),
    sub_group_id TEXT NOT NULL,
    combination_code TEXT,
    set_code TEXT,
    exam_level TEXT CHECK (exam_level IS NULL OR exam_level IN ('bachelor', 'master', 'doctorate')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    selected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, exam_year)
);
CREATE INDEX IF NOT EXISTS exam_selections_user_idx ON exam_selections (user_id);

CREATE TABLE IF NOT EXISTS learning_course_selections (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    exam_level TEXT NOT NULL CHECK (exam_level IN ('bachelor', 'master', 'doctorate')),
    sub_group_id TEXT NOT NULL,
    course_id TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    priority SMALLINT NOT NULL DEFAULT 0,
    selected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deactivated_at TIMESTAMPTZ,
    UNIQUE (user_id, exam_level, sub_group_id, course_id)
);
CREATE INDEX IF NOT EXISTS learning_course_selections_user_idx
    ON learning_course_selections (user_id);

CREATE TABLE IF NOT EXISTS exam_sessions (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    level TEXT NOT NULL CHECK (level IN ('doctorate', 'master')),
    exam_year INTEGER NOT NULL CHECK (exam_year BETWEEN 1390 AND 1420),
    sub_group_id TEXT NOT NULL,
    booklet_code TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'submitted', 'scored')),
    plan_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
    disclosures JSONB NOT NULL DEFAULT '[]'::jsonb,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '3 hours'),
    submitted_at TIMESTAMPTZ,
    report JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS exam_sessions_user_idx ON exam_sessions (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS exam_session_responses (
    session_id UUID NOT NULL REFERENCES exam_sessions(id) ON DELETE CASCADE,
    question_id TEXT NOT NULL,
    selected_option INTEGER NOT NULL,
    is_correct BOOLEAN NOT NULL,
    response_time_ms INTEGER,
    answered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (session_id, question_id)
);
