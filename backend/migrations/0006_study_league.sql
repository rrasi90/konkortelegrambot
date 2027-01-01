-- Additive study league: daily points per user, aggregated weekly/monthly.
-- Keeps the core snapshot and existing tables untouched.
CREATE TABLE IF NOT EXISTS study_league_points (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day DATE NOT NULL,
    points INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, day)
);

CREATE INDEX IF NOT EXISTS idx_study_league_points_day
    ON study_league_points (day);
