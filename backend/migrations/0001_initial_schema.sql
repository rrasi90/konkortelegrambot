-- AEL Konkor Backend — PostgreSQL 17 Initial Schema
-- Preserves all canonical content IDs, supports persistent FSRS scheduling,
-- idempotent Telegram webhook processing, and server-authoritative grading.

CREATE TABLE IF NOT EXISTS exam_levels (
    id TEXT PRIMARY KEY,
    title_fa TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS subjects (
    id TEXT PRIMARY KEY,
    title_fa TEXT NOT NULL,
    short_title_fa TEXT NOT NULL DEFAULT '',
    hue TEXT NOT NULL DEFAULT '#10b981',
    active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS majors (
    id TEXT PRIMARY KEY,
    level_id TEXT NOT NULL REFERENCES exam_levels(id),
    family TEXT NOT NULL DEFAULT '',
    title_fa TEXT NOT NULL,
    hint_fa TEXT NOT NULL DEFAULT '',
    exam_code TEXT,
    active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS major_subjects (
    major_id TEXT NOT NULL REFERENCES majors(id) ON DELETE CASCADE,
    subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (major_id, subject_id)
);

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY,
    telegram_user_id BIGINT UNIQUE NOT NULL,
    username TEXT,
    first_name TEXT,
    last_name TEXT,
    language_code TEXT,
    level_id TEXT REFERENCES exam_levels(id),
    major_id TEXT REFERENCES majors(id),
    status TEXT NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_settings (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    theme TEXT NOT NULL DEFAULT 'auto',
    daily_goal_questions INTEGER NOT NULL DEFAULT 20,
    daily_goal_cards INTEGER NOT NULL DEFAULT 15,
    reminder_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    reminder_time TEXT,
    settings_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_subjects (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    selected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, subject_id)
);

CREATE TABLE IF NOT EXISTS telegram_updates (
    update_id BIGINT PRIMARY KEY,
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    update_type TEXT NOT NULL DEFAULT 'unknown',
    processed BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS content_versions (
    version_key TEXT PRIMARY KEY,
    source_name TEXT NOT NULL,
    record_count INTEGER NOT NULL DEFAULT 0,
    checksum TEXT,
    imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS questions (
    id TEXT PRIMARY KEY,
    level_id TEXT REFERENCES exam_levels(id),
    subject_id TEXT REFERENCES subjects(id),
    exam_year INTEGER,
    exam_code TEXT,
    question_number INTEGER,
    stem TEXT NOT NULL,
    options_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    correct_option INTEGER,
    accepted_correct_options JSONB NOT NULL DEFAULT '[]'::jsonb,
    explanation TEXT NOT NULL DEFAULT '',
    trap_note TEXT NOT NULL DEFAULT '',
    source_text TEXT NOT NULL DEFAULT '',
    key_status TEXT NOT NULL DEFAULT 'pending',
    verified BOOLEAN NOT NULL DEFAULT FALSE,
    verifier TEXT,
    quarantined BOOLEAN NOT NULL DEFAULT FALSE,
    visible_public BOOLEAN NOT NULL DEFAULT FALSE,
    search_text_norm TEXT NOT NULL DEFAULT '',
    content_version TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_questions_filter
    ON questions(level_id, subject_id, exam_year)
    WHERE visible_public = TRUE AND quarantined = FALSE;

CREATE INDEX IF NOT EXISTS idx_questions_subject
    ON questions(subject_id)
    WHERE visible_public = TRUE AND quarantined = FALSE;

CREATE TABLE IF NOT EXISTS exams (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    level_id TEXT,
    subject_id TEXT,
    exam_year INTEGER,
    question_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted', 'abandoned')),
    score_percent DOUBLE PRECISION,
    correct_count INTEGER,
    wrong_count INTEGER,
    blank_count INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    submitted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_exams_user_created ON exams(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS exam_answers (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    exam_id UUID REFERENCES exams(id) ON DELETE CASCADE,
    question_id TEXT NOT NULL REFERENCES questions(id),
    selected_option INTEGER,
    is_correct BOOLEAN,
    idempotency_key TEXT,
    answered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (exam_id, question_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_exam_answers_idem
    ON exam_answers(user_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_exam_answers_user_question
    ON exam_answers(user_id, question_id, answered_at DESC);

CREATE TABLE IF NOT EXISTS flashcards (
    id TEXT PRIMARY KEY,
    subject_id TEXT REFERENCES subjects(id),
    course_id TEXT NOT NULL DEFAULT '',
    chapter TEXT NOT NULL DEFAULT '',
    topic TEXT NOT NULL DEFAULT '',
    card_type TEXT NOT NULL DEFAULT 'term',
    layer TEXT NOT NULL DEFAULT 'L1',
    difficulty TEXT NOT NULL DEFAULT 'basic',
    front TEXT NOT NULL,
    back TEXT NOT NULL,
    source_text TEXT NOT NULL DEFAULT '',
    tags_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    verified BOOLEAN NOT NULL DEFAULT FALSE,
    quarantined BOOLEAN NOT NULL DEFAULT FALSE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_flashcards_subject
    ON flashcards(subject_id, active)
    WHERE active = TRUE AND quarantined = FALSE;

CREATE TABLE IF NOT EXISTS fsrs_state (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    flashcard_id TEXT NOT NULL REFERENCES flashcards(id) ON DELETE CASCADE,
    stability DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    difficulty DOUBLE PRECISION NOT NULL DEFAULT 5.0,
    reps INTEGER NOT NULL DEFAULT 0,
    lapses INTEGER NOT NULL DEFAULT 0,
    state TEXT NOT NULL DEFAULT 'new' CHECK (state IN ('new', 'learning', 'review', 'relearning')),
    last_rating INTEGER,
    last_review_at TIMESTAMPTZ,
    next_review_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    correct_count INTEGER NOT NULL DEFAULT 0,
    wrong_count INTEGER NOT NULL DEFAULT 0,
    algorithm_version TEXT NOT NULL DEFAULT 'fsrs-5-lite',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, flashcard_id)
);

CREATE INDEX IF NOT EXISTS idx_fsrs_state_due
    ON fsrs_state(user_id, next_review_at ASC);

CREATE TABLE IF NOT EXISTS flashcard_reviews (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    flashcard_id TEXT NOT NULL REFERENCES flashcards(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 4),
    elapsed_days DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    scheduled_days DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    reviewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_flashcard_reviews_user
    ON flashcard_reviews(user_id, reviewed_at DESC);

CREATE TABLE IF NOT EXISTS content_reports (
    id UUID PRIMARY KEY,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    details TEXT NOT NULL,
    context_ref TEXT,
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'resolved', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_content_reports_status
    ON content_reports(status, created_at DESC);

CREATE TABLE IF NOT EXISTS user_events (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
