-- AEL lightweight SQLite schema (WAL + STRICT + FTS5 on normalized Persian text)
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS exam_levels (
  id TEXT PRIMARY KEY,
  title_fa TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
) STRICT;

CREATE TABLE IF NOT EXISTS majors (
  id TEXT PRIMARY KEY,
  level_id TEXT NOT NULL REFERENCES exam_levels(id),
  family TEXT NOT NULL,
  title_fa TEXT NOT NULL,
  hint_fa TEXT NOT NULL DEFAULT '',
  exam_code TEXT,
  active INTEGER NOT NULL DEFAULT 1
) STRICT;

CREATE TABLE IF NOT EXISTS subjects (
  id TEXT PRIMARY KEY,
  title_fa TEXT NOT NULL,
  short_title_fa TEXT NOT NULL,
  hue TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
) STRICT;

CREATE TABLE IF NOT EXISTS major_subjects (
  major_id TEXT NOT NULL REFERENCES majors(id),
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (major_id, subject_id)
) STRICT;

CREATE TABLE IF NOT EXISTS user_selected_subjects (
  telegram_user_id INTEGER NOT NULL,
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (telegram_user_id, subject_id)
) STRICT;

CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  level_id TEXT NOT NULL REFERENCES exam_levels(id),
  stem TEXT NOT NULL,
  explanation TEXT NOT NULL DEFAULT '',
  search_text_norm TEXT NOT NULL,
  key_status TEXT NOT NULL DEFAULT 'pending',
  correct_option_index INTEGER,
  visible_public INTEGER NOT NULL DEFAULT 0
) STRICT;

CREATE INDEX IF NOT EXISTS idx_questions_public_filter
  ON questions(subject_id, level_id, visible_public)
  WHERE visible_public = 1 AND key_status = 'verified';

-- FTS5 index built strictly over pre-normalized Persian text (Arabic y/k unified, ZWNJ normalized)
CREATE VIRTUAL TABLE IF NOT EXISTS questions_fts USING fts5 (
  stem,
  explanation,
  search_text_norm,
  content='questions',
  content_rowid='rowid',
  tokenize='unicode61'
);

CREATE TRIGGER IF NOT EXISTS questions_ai AFTER INSERT ON questions BEGIN
  INSERT INTO questions_fts(rowid, stem, explanation, search_text_norm)
  VALUES (new.rowid, new.stem, new.explanation, new.search_text_norm);
END;

CREATE TRIGGER IF NOT EXISTS questions_ad AFTER DELETE ON questions BEGIN
  INSERT INTO questions_fts(questions_fts, rowid, stem, explanation, search_text_norm)
  VALUES ('delete', old.rowid, old.stem, old.explanation, old.search_text_norm);
END;

CREATE TRIGGER IF NOT EXISTS questions_au AFTER UPDATE ON questions BEGIN
  INSERT INTO questions_fts(questions_fts, rowid, stem, explanation, search_text_norm)
  VALUES ('delete', old.rowid, old.stem, old.explanation, old.search_text_norm);
  INSERT INTO questions_fts(rowid, stem, explanation, search_text_norm)
  VALUES (new.rowid, new.stem, new.explanation, new.search_text_norm);
END;

CREATE TABLE IF NOT EXISTS audio_episodes (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  title_fa TEXT NOT NULL,
  duration_sec INTEGER NOT NULL,
  object_key TEXT NOT NULL,
  chapters_json TEXT NOT NULL DEFAULT '[]',
  transcript_md TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1
) STRICT;

CREATE TABLE IF NOT EXISTS content_reports (
  id TEXT PRIMARY KEY,
  telegram_user_id INTEGER NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('question', 'flashcard', 'audio_episode', 'screen', 'app')),
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT NOT NULL,
  context_ref TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'resolved', 'rejected')),
  admin_note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
) STRICT;

CREATE INDEX IF NOT EXISTS idx_reports_status_created
  ON content_reports(status, created_at DESC);
