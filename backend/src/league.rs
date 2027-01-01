//! Study league — additive weekly/monthly leaderboard.
//!
//! Points come from the client review log and are sent to
//! `POST /api/league/activity`. The server aggregates daily points in
//! `study_league_points` and exposes top entries plus the caller's rank.
//! Iran's week starts on Saturday and all period boundaries use Tehran time.

use axum::{
    Json,
    extract::{Query, State},
    http::HeaderMap,
};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::FromRow;
use std::sync::Arc;

use crate::{AppState, auth::extract_session_from_headers, common::AppError};

/// Maximum points accepted in one request. Mirrors `MAX_LEAGUE_POST_POINTS`
/// on the client.
const MAX_POINTS_PER_REQUEST: i64 = 120;
/// Hard daily cap per user to keep farming and load bounded.
const MAX_POINTS_PER_DAY: i64 = 600;

#[derive(Debug, Deserialize)]
pub struct LeagueActivityRequest {
    pub points: i64,
}

#[derive(Debug, Deserialize)]
pub struct LeaderboardQuery {
    pub period: Option<String>,
}

#[derive(Debug, FromRow)]
struct LeaderboardRow {
    rank: i64,
    points: i64,
    total: i64,
    is_me: bool,
    first_name: Option<String>,
    last_name: Option<String>,
    username: Option<String>,
}

fn display_name(row: &LeaderboardRow) -> String {
    let full = [row.first_name.as_deref(), row.last_name.as_deref()]
        .into_iter()
        .flatten()
        .map(str::trim)
        .filter(|part| !part.is_empty())
        .collect::<Vec<_>>()
        .join(" ");
    if !full.is_empty() {
        return full;
    }
    if let Some(username) = row.username.as_deref() {
        let trimmed = username.trim();
        if !trimmed.is_empty() {
            return trimmed.to_string();
        }
    }
    "مطالعه‌گر".to_string()
}

/// Records points earned today. The date is computed in Tehran time so the
/// weekly/monthly boundaries match what the client shows.
pub async fn record_activity(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<LeagueActivityRequest>,
) -> Result<Json<Value>, AppError> {
    let session = extract_session_from_headers(&headers, &state.config.session_secret)?;
    if !(1..=MAX_POINTS_PER_REQUEST).contains(&payload.points) {
        return Err(AppError::BadRequest(
            "امتیاز باید بین ۱ تا ۱۲۰ باشد".into(),
        ));
    }

    let day: chrono::NaiveDate =
        sqlx::query_scalar("SELECT (NOW() AT TIME ZONE 'Asia/Tehran')::date")
            .fetch_one(&state.pool)
            .await?;

    let today_points: i64 = sqlx::query_scalar(
        r#"
        INSERT INTO study_league_points (user_id, day, points, updated_at)
        VALUES ($1, $2, $3, NOW())
        ON CONFLICT (user_id, day) DO UPDATE SET
            points = LEAST($4, study_league_points.points + EXCLUDED.points),
            updated_at = NOW()
        RETURNING points::bigint
        "#,
    )
    .bind(session.uid)
    .bind(day)
    .bind(payload.points as i32)
    .bind(MAX_POINTS_PER_DAY as i32)
    .fetch_one(&state.pool)
    .await?;

    Ok(Json(json!({ "ok": true, "points": today_points })))
}

/// Returns the top 20 users for this week or month, plus the caller's own
/// rank when outside the top list.
pub async fn leaderboard(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<LeaderboardQuery>,
) -> Result<Json<Value>, AppError> {
    let session = extract_session_from_headers(&headers, &state.config.session_secret)?;
    let period = q.period.as_deref().unwrap_or("week");
    let start_expr = match period {
        "week" => {
            // Saturday-start week in Tehran time: ISODOW is Monday=1..Sunday=7,
            // so (ISODOW + 1) % 7 is the number of days since Saturday.
            "((NOW() AT TIME ZONE 'Asia/Tehran')::date - ((((EXTRACT(ISODOW FROM (NOW() AT TIME ZONE 'Asia/Tehran')::date))::int + 1) % 7)))"
        }
        "month" => "date_trunc('month', (NOW() AT TIME ZONE 'Asia/Tehran')::date)::date",
        _ => return Err(AppError::BadRequest("دوره باید هفته یا ماه باشد".into())),
    };

    let sql = format!(
        r#"
        WITH period_points AS (
            SELECT user_id, SUM(points)::bigint AS points
            FROM study_league_points
            WHERE day >= {start_expr}
            GROUP BY user_id
        ),
        ranked AS (
            SELECT
                user_id,
                points,
                ROW_NUMBER() OVER (ORDER BY points DESC, user_id ASC) AS rank,
                COUNT(*) OVER () AS total
            FROM period_points
        )
        SELECT
            r.rank::bigint AS rank,
            r.points::bigint AS points,
            r.total::bigint AS total,
            (r.user_id = $1) AS is_me,
            u.first_name,
            u.last_name,
            u.username
        FROM ranked r
        JOIN users u ON u.id = r.user_id
        WHERE r.rank <= 20 OR r.user_id = $1
        ORDER BY r.rank ASC
        "#
    );

    let rows = sqlx::query_as::<_, LeaderboardRow>(sqlx::AssertSqlSafe(sql))
        .bind(session.uid)
        .fetch_all(&state.pool)
        .await?;

    let total = rows.first().map(|row| row.total).unwrap_or(0);
    let mut entries: Vec<Value> = Vec::new();
    let mut me: Option<Value> = None;

    for row in &rows {
        if row.is_me {
            me = Some(json!({ "rank": row.rank, "points": row.points }));
        }
        if row.rank <= 20 {
            entries.push(json!({
                "rank": row.rank,
                "displayName": display_name(row),
                "points": row.points,
                "isMe": row.is_me,
            }));
        }
    }

    Ok(Json(json!({
        "ok": true,
        "period": period,
        "entries": entries,
        "me": me,
        "totalParticipants": total,
    })))
}
