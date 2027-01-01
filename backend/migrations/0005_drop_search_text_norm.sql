-- 0005 - Drop the unused normalized search column.
-- `questions.search_text_norm` duplicated stem+explanation (~13 MB of the 29 MB
-- database) and was never read by any API or query. The importer no longer
-- writes it. A plain DROP keeps the migration fast and reversible by re-import.

ALTER TABLE questions DROP COLUMN IF EXISTS search_text_norm;

-- Supports the hourly cleanup of expired practice attempt tickets.
CREATE INDEX IF NOT EXISTS idx_practice_attempts_expires_at
    ON practice_attempts(expires_at);
