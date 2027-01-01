use axum::{
    Json,
    extract::{Path, Query, State},
    http::HeaderMap,
};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::Row;
use sqlx::postgres::PgRow;
use std::sync::Arc;
use uuid::Uuid;

use crate::{
    AppState,
    auth::{constant_time_eq_str, extract_session_from_headers},
    common::AppError,
};

const ALLOWED_STATUSES: &[&str] = &[
    "new",
    "triaged",
    "open",
    "pending",
    "in_progress",
    "waiting_for_user",
    "answered",
    "resolved",
    "closed",
    "rejected",
];

#[derive(Debug, Clone)]
pub struct AdminActor {
    pub label: String,
    pub telegram_user_id: Option<i64>,
}

/// Fail-closed admin gate:
/// 1) optional `x-admin-token` matching `ADMIN_API_TOKEN` (server only), or
/// 2) a valid Telegram session whose numeric id is in `ADMIN_TELEGRAM_IDS` or
///    whose Telegram username is in `ADMIN_TELEGRAM_USERNAMES`.
///
/// The owner account `@Rera101` (id 345648482) is always allowed. Every other
/// account receives 403 from all `/api/admin/*` routes.
pub async fn require_admin(state: &AppState, headers: &HeaderMap) -> Result<AdminActor, AppError> {
    if let Some(expected) = state.config.admin_api_token.as_deref()
        && let Some(got) = headers
            .get("x-admin-token")
            .and_then(|v| v.to_str().ok())
            .map(str::trim)
            .filter(|v| !v.is_empty())
    {
        if constant_time_eq_str(expected, got) {
            return Ok(AdminActor {
                label: "api-token".to_string(),
                telegram_user_id: None,
            });
        }
        return Err(AppError::Forbidden("توکن مدیریت نامعتبر است".into()));
    }

    let session = extract_session_from_headers(headers, &state.config.session_secret)?;
    let mut allowed = state.config.admin_telegram_ids.contains(&session.tgid);
    if !allowed {
        let username: Option<String> =
            sqlx::query_scalar::<_, Option<String>>("SELECT username FROM users WHERE id = $1")
                .bind(session.uid)
                .fetch_optional(&state.pool)
                .await?
                .flatten();
        let normalized = username
            .unwrap_or_default()
            .trim()
            .trim_start_matches('@')
            .to_lowercase();
        allowed = !normalized.is_empty()
            && state
                .config
                .admin_telegram_usernames
                .iter()
                .any(|name| name == &normalized);
    }
    if allowed {
        Ok(AdminActor {
            label: format!("tg:{}", session.tgid),
            telegram_user_id: Some(session.tgid),
        })
    } else {
        Err(AppError::Forbidden("دسترسی مدیریت مجاز نیست".into()))
    }
}

pub async fn me(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, AppError> {
    let actor = require_admin(&state, &headers).await?;
    Ok(Json(json!({
        "ok": true,
        "admin": true,
        "actor": actor.label,
        "telegramUserId": actor.telegram_user_id,
    })))
}

pub async fn stats(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, AppError> {
    require_admin(&state, &headers).await?;

    let users_total: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users")
        .fetch_one(&state.pool)
        .await?;
    let users_7d: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM users WHERE created_at >= NOW() - INTERVAL '7 days'",
    )
    .fetch_one(&state.pool)
    .await?;
    let users_30d: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM users WHERE created_at >= NOW() - INTERVAL '30 days'",
    )
    .fetch_one(&state.pool)
    .await?;
    let questions_visible: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM questions WHERE visible_public = TRUE AND quarantined = FALSE",
    )
    .fetch_one(&state.pool)
    .await?;
    let questions_total: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM questions")
        .fetch_one(&state.pool)
        .await?;
    let flashcards_active: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM flashcards WHERE active = TRUE AND quarantined = FALSE",
    )
    .fetch_one(&state.pool)
    .await?;
    let exams_total: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM exams")
        .fetch_one(&state.pool)
        .await?;
    let answers_total: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM exam_answers")
        .fetch_one(&state.pool)
        .await?;
    let reviews_total: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM flashcard_reviews")
        .fetch_one(&state.pool)
        .await?;
    let threads_total: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM feedback_threads")
        .fetch_one(&state.pool)
        .await?;
    let threads_open: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM feedback_threads WHERE status NOT IN ('resolved', 'closed', 'rejected')",
    )
    .fetch_one(&state.pool)
    .await?;
    let threads_new: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM feedback_threads WHERE status = 'new'")
            .fetch_one(&state.pool)
            .await?;
    let content_reports_total: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM content_reports")
        .fetch_one(&state.pool)
        .await?;
    let content_reports_open: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM content_reports WHERE status NOT IN ('resolved', 'closed', 'rejected')",
    )
    .fetch_one(&state.pool)
    .await?;
    let telegram_messages_total: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM telegram_messages")
        .fetch_one(&state.pool)
        .await?;
    let telegram_messages_7d: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM telegram_messages WHERE received_at >= NOW() - INTERVAL '7 days'",
    )
    .fetch_one(&state.pool)
    .await?;

    let study = study_summary(&state).await?;
    let top_user = study_users(&state)
        .await?
        .into_iter()
        .find(|user| user.get::<i64, _>("seconds") > 0)
        .map(|row| study_user_json(&row));
    let avg_all = if study.total_users > 0 {
        round_minutes(study.total_seconds as f64 / study.total_users as f64)
    } else {
        0.0
    };
    let avg_active = if study.active_users > 0 {
        round_minutes(study.total_seconds as f64 / study.active_users as f64)
    } else {
        0.0
    };

    Ok(Json(json!({
        "ok": true,
        "stats": {
            "usersTotal": users_total,
            "users7d": users_7d,
            "users30d": users_30d,
            "questionsVisible": questions_visible,
            "questionsTotal": questions_total,
            "flashcardsActive": flashcards_active,
            "examsTotal": exams_total,
            "answersTotal": answers_total,
            "reviewsTotal": reviews_total,
            "threadsTotal": threads_total,
            "threadsOpen": threads_open,
            "threadsNew": threads_new,
            "contentReportsTotal": content_reports_total,
            "contentReportsOpen": content_reports_open,
            "telegramMessagesTotal": telegram_messages_total,
            "telegramMessages7d": telegram_messages_7d,
            "totalStudyMinutes": round_minutes(study.total_seconds as f64),
            "avgStudyMinutesAll": avg_all,
            "avgStudyMinutesActive": avg_active,
            "activeStudyUsers": study.active_users,
            "topUser": top_user,
        }
    })))
}

const STUDY_EVENTS_CTE: &str = r#"
WITH events AS (
    SELECT user_id, consumed_at AS ts FROM practice_attempts WHERE consumed_at IS NOT NULL
    UNION ALL
    SELECT user_id, answered_at AS ts FROM exam_answers
    UNION ALL
    SELECT user_id, reviewed_at AS ts FROM flashcard_reviews
    UNION ALL
    SELECT user_id, submitted_at AS ts FROM exams WHERE submitted_at IS NOT NULL
    UNION ALL
    SELECT user_id, created_at AS ts FROM exams
),
ordered AS (
    SELECT user_id, ts,
           LEAST(GREATEST(EXTRACT(EPOCH FROM (ts - LAG(ts) OVER (PARTITION BY user_id ORDER BY ts))), 0), 900) AS gap
    FROM events
),
durations AS (
    SELECT user_id, SUM(CASE WHEN gap IS NULL THEN 60 ELSE gap END) AS seconds
    FROM ordered
    GROUP BY user_id
)
"#;

struct StudySummary {
    total_users: i64,
    active_users: i64,
    total_seconds: i64,
}

fn round_minutes(seconds: f64) -> f64 {
    ((seconds / 60.0) * 10.0).round() / 10.0
}

/// Estimated study time per user: every recorded activity event adds its gap to
/// the previous event, capped at 15 minutes, and the first event adds one minute.
async fn study_summary(state: &AppState) -> Result<StudySummary, AppError> {
    let sql = format!(
        r#"{STUDY_EVENTS_CTE}
        SELECT
            (SELECT COUNT(*) FROM users)::bigint AS total_users,
            (SELECT COUNT(*) FROM users u JOIN durations d ON d.user_id = u.id WHERE d.seconds > 0)::bigint AS active_users,
            COALESCE((SELECT SUM(d.seconds) FROM durations d JOIN users u ON u.id = d.user_id), 0)::bigint AS total_seconds
        "#
    );
    let row = sqlx::query(sqlx::AssertSqlSafe(sql)).fetch_one(&state.pool).await?;
    Ok(StudySummary {
        total_users: row.get("total_users"),
        active_users: row.get("active_users"),
        total_seconds: row.get("total_seconds"),
    })
}

async fn study_users(state: &AppState) -> Result<Vec<PgRow>, AppError> {
    let sql = format!(
        r#"{STUDY_EVENTS_CTE}
        SELECT u.id::text AS id,
               u.telegram_user_id,
               u.username,
               u.first_name,
               u.last_name,
               u.created_at,
               COALESCE(ROUND(d.seconds), 0)::bigint AS seconds,
               gs.last_active,
               (SELECT COUNT(*)::bigint FROM practice_attempts p WHERE p.user_id = u.id AND p.consumed_at IS NOT NULL) AS attempts,
               (SELECT COUNT(*)::bigint FROM exam_answers a WHERE a.user_id = u.id) AS answers,
               (SELECT COUNT(*)::bigint FROM flashcard_reviews r WHERE r.user_id = u.id) AS reviews,
               (SELECT COUNT(*)::bigint FROM exams e WHERE e.user_id = u.id) AS exams
        FROM users u
        LEFT JOIN durations d ON d.user_id = u.id
        LEFT JOIN (
            SELECT user_id, MAX(ts) AS last_active FROM events GROUP BY user_id
        ) gs ON gs.user_id = u.id
        ORDER BY seconds DESC, u.created_at ASC
        LIMIT 200
        "#
    );
    Ok(sqlx::query(sqlx::AssertSqlSafe(sql)).fetch_all(&state.pool).await?)
}

fn study_user_json(row: &PgRow) -> Value {
    let username: Option<String> = row.get("username");
    let first: Option<String> = row.get("first_name");
    let last: Option<String> = row.get("last_name");
    let telegram_user_id: i64 = row.get("telegram_user_id");
    let full_name = format!("{} {}", first.unwrap_or_default(), last.unwrap_or_default())
        .trim()
        .to_string();
    let display_name = if !full_name.is_empty() {
        full_name
    } else if let Some(name) = username.as_deref().filter(|name| !name.trim().is_empty()) {
        format!("@{name}")
    } else {
        format!("کاربر {telegram_user_id}")
    };
    let seconds: i64 = row.get("seconds");
    let last_active: Option<chrono::DateTime<chrono::Utc>> = row.get("last_active");
    let created_at: chrono::DateTime<chrono::Utc> = row.get("created_at");
    json!({
        "id": row.get::<String, _>("id"),
        "telegramUserId": telegram_user_id,
        "username": username,
        "firstName": row.get::<Option<String>, _>("first_name"),
        "lastName": row.get::<Option<String>, _>("last_name"),
        "displayName": display_name,
        "studySeconds": seconds,
        "studyMinutes": round_minutes(seconds as f64),
        "attempts": row.get::<i64, _>("attempts"),
        "answers": row.get::<i64, _>("answers"),
        "reviews": row.get::<i64, _>("reviews"),
        "exams": row.get::<i64, _>("exams"),
        "lastActiveAt": last_active.map(|v| v.to_rfc3339()),
        "createdAt": created_at.to_rfc3339(),
    })
}

/// Admin analytics: averages, top study time, per-user rows, daily activity,
/// and breakdowns for reports, questions, flashcards, exams and Telegram.
pub async fn analytics(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, AppError> {
    require_admin(&state, &headers).await?;

    let summary = study_summary(&state).await?;
    let user_rows = study_users(&state).await?;
    let users: Vec<Value> = user_rows.iter().map(study_user_json).collect();
    let top_user = user_rows
        .iter()
        .find(|row| row.get::<i64, _>("seconds") > 0)
        .map(study_user_json);
    let avg_all = if summary.total_users > 0 {
        round_minutes(summary.total_seconds as f64 / summary.total_users as f64)
    } else {
        0.0
    };
    let avg_active = if summary.active_users > 0 {
        round_minutes(summary.total_seconds as f64 / summary.active_users as f64)
    } else {
        0.0
    };

    let daily_rows = sqlx::query(
        r#"
        WITH days AS (
            SELECT generate_series(
                ((NOW() AT TIME ZONE 'Asia/Tehran')::date - INTERVAL '13 days')::date,
                (NOW() AT TIME ZONE 'Asia/Tehran')::date,
                INTERVAL '1 day'
            )::date AS day
        ),
        signups AS (
            SELECT (created_at AT TIME ZONE 'Asia/Tehran')::date AS day, COUNT(*) AS c FROM users GROUP BY 1
        ),
        answers AS (
            SELECT (answered_at AT TIME ZONE 'Asia/Tehran')::date AS day, COUNT(*) AS c FROM exam_answers GROUP BY 1
        ),
        reviews AS (
            SELECT (reviewed_at AT TIME ZONE 'Asia/Tehran')::date AS day, COUNT(*) AS c FROM flashcard_reviews GROUP BY 1
        ),
        attempts AS (
            SELECT (consumed_at AT TIME ZONE 'Asia/Tehran')::date AS day, COUNT(*) AS c FROM practice_attempts WHERE consumed_at IS NOT NULL GROUP BY 1
        ),
        exams_done AS (
            SELECT (submitted_at AT TIME ZONE 'Asia/Tehran')::date AS day, COUNT(*) AS c FROM exams WHERE submitted_at IS NOT NULL GROUP BY 1
        ),
        msgs AS (
            SELECT (received_at AT TIME ZONE 'Asia/Tehran')::date AS day, COUNT(*) AS c FROM telegram_messages GROUP BY 1
        ),
        active AS (
            SELECT day, COUNT(DISTINCT user_id) AS c FROM (
                SELECT (answered_at AT TIME ZONE 'Asia/Tehran')::date AS day, user_id FROM exam_answers
                UNION ALL SELECT (reviewed_at AT TIME ZONE 'Asia/Tehran')::date, user_id FROM flashcard_reviews
                UNION ALL SELECT (consumed_at AT TIME ZONE 'Asia/Tehran')::date, user_id FROM practice_attempts WHERE consumed_at IS NOT NULL
                UNION ALL SELECT (submitted_at AT TIME ZONE 'Asia/Tehran')::date, user_id FROM exams WHERE submitted_at IS NOT NULL
            ) x GROUP BY day
        )
        SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
               COALESCE(s.c, 0)::bigint AS signups,
               COALESCE(a.c, 0)::bigint AS answers,
               COALESCE(r.c, 0)::bigint AS reviews,
               COALESCE(p.c, 0)::bigint AS attempts,
               COALESCE(e.c, 0)::bigint AS exams,
               COALESCE(m.c, 0)::bigint AS messages,
               COALESCE(ac.c, 0)::bigint AS active_users
        FROM days d
        LEFT JOIN signups s ON s.day = d.day
        LEFT JOIN answers a ON a.day = d.day
        LEFT JOIN reviews r ON r.day = d.day
        LEFT JOIN attempts p ON p.day = d.day
        LEFT JOIN exams_done e ON e.day = d.day
        LEFT JOIN msgs m ON m.day = d.day
        LEFT JOIN active ac ON ac.day = d.day
        ORDER BY d.day ASC
        "#,
    )
    .fetch_all(&state.pool)
    .await?;
    let daily: Vec<Value> = daily_rows
        .into_iter()
        .map(|row| {
            json!({
                "date": row.get::<String, _>("day"),
                "signups": row.get::<i64, _>("signups"),
                "answers": row.get::<i64, _>("answers"),
                "reviews": row.get::<i64, _>("reviews"),
                "attempts": row.get::<i64, _>("attempts"),
                "exams": row.get::<i64, _>("exams"),
                "telegramMessages": row.get::<i64, _>("messages"),
                "activeUsers": row.get::<i64, _>("active_users"),
            })
        })
        .collect();

    let report_status_rows = sqlx::query(
        r#"
        SELECT status AS key, COUNT(*)::bigint AS count FROM (
            SELECT status FROM feedback_threads
            UNION ALL
            SELECT status FROM content_reports
        ) r
        GROUP BY status
        ORDER BY count DESC
        "#,
    )
    .fetch_all(&state.pool)
    .await?;
    let reports_by_status: Vec<Value> = report_status_rows
        .into_iter()
        .map(|row| json!({ "key": row.get::<String, _>("key"), "count": row.get::<i64, _>("count") }))
        .collect();

    let report_category_rows = sqlx::query(
        r#"
        SELECT category AS key, COUNT(*)::bigint AS count FROM (
            SELECT category FROM feedback_threads
            UNION ALL
            SELECT CASE WHEN target_type = 'question' THEN 'question_report' ELSE 'content_issue' END AS category FROM content_reports
        ) c
        GROUP BY category
        ORDER BY count DESC
        "#,
    )
    .fetch_all(&state.pool)
    .await?;
    let reports_by_category: Vec<Value> = report_category_rows
        .into_iter()
        .map(|row| json!({ "key": row.get::<String, _>("key"), "count": row.get::<i64, _>("count") }))
        .collect();

    let question_level_rows = sqlx::query(
        r#"
        SELECT COALESCE(q.level_id, 'other') AS key,
               COALESCE(l.title_fa, 'بدون مقطع') AS title,
               COUNT(*) FILTER (WHERE q.visible_public AND NOT q.quarantined)::bigint AS visible,
               COUNT(*)::bigint AS total
        FROM questions q
        LEFT JOIN exam_levels l ON l.id = q.level_id
        GROUP BY q.level_id, l.title_fa
        ORDER BY total DESC
        "#,
    )
    .fetch_all(&state.pool)
    .await?;
    let questions_by_level: Vec<Value> = question_level_rows
        .into_iter()
        .map(|row| {
            json!({
                "key": row.get::<String, _>("key"),
                "title": row.get::<String, _>("title"),
                "visible": row.get::<i64, _>("visible"),
                "total": row.get::<i64, _>("total"),
            })
        })
        .collect();

    let question_subject_rows = sqlx::query(
        r#"
        SELECT COALESCE(q.subject_id, 'other') AS key,
               COALESCE(s.title_fa, 'بدون درس') AS title,
               COUNT(*) FILTER (WHERE q.visible_public AND NOT q.quarantined)::bigint AS visible,
               COUNT(*)::bigint AS total
        FROM questions q
        LEFT JOIN subjects s ON s.id = q.subject_id
        GROUP BY q.subject_id, s.title_fa
        ORDER BY visible DESC, total DESC
        LIMIT 15
        "#,
    )
    .fetch_all(&state.pool)
    .await?;
    let questions_by_subject: Vec<Value> = question_subject_rows
        .into_iter()
        .map(|row| {
            json!({
                "key": row.get::<String, _>("key"),
                "title": row.get::<String, _>("title"),
                "visible": row.get::<i64, _>("visible"),
                "total": row.get::<i64, _>("total"),
            })
        })
        .collect();

    let flashcard_rows = sqlx::query(
        r#"
        SELECT COALESCE(f.subject_id, 'other') AS key,
               COALESCE(s.title_fa, 'بدون درس') AS title,
               COUNT(*)::bigint AS count
        FROM flashcards f
        LEFT JOIN subjects s ON s.id = f.subject_id
        WHERE f.active = TRUE AND f.quarantined = FALSE
        GROUP BY f.subject_id, s.title_fa
        ORDER BY count DESC
        LIMIT 15
        "#,
    )
    .fetch_all(&state.pool)
    .await?;
    let flashcards_by_subject: Vec<Value> = flashcard_rows
        .into_iter()
        .map(|row| {
            json!({
                "key": row.get::<String, _>("key"),
                "title": row.get::<String, _>("title"),
                "count": row.get::<i64, _>("count"),
            })
        })
        .collect();

    let users_level_rows = sqlx::query(
        r#"
        SELECT COALESCE(u.level_id, 'none') AS key,
               COALESCE(l.title_fa, 'انتخاب نشده') AS title,
               COUNT(*)::bigint AS count
        FROM users u
        LEFT JOIN exam_levels l ON l.id = u.level_id
        GROUP BY u.level_id, l.title_fa
        ORDER BY count DESC
        "#,
    )
    .fetch_all(&state.pool)
    .await?;
    let users_by_level: Vec<Value> = users_level_rows
        .into_iter()
        .map(|row| {
            json!({
                "key": row.get::<String, _>("key"),
                "title": row.get::<String, _>("title"),
                "count": row.get::<i64, _>("count"),
            })
        })
        .collect();

    let exam_row = sqlx::query(
        r#"
        SELECT COUNT(*)::bigint AS total,
               COUNT(*) FILTER (WHERE status = 'submitted')::bigint AS submitted,
               COALESCE(AVG(score_percent) FILTER (WHERE status = 'submitted'), 0)::float8 AS avg_score
        FROM exams
        "#,
    )
    .fetch_one(&state.pool)
    .await?;
    let exam_total: i64 = exam_row.get("total");
    let exam_submitted: i64 = exam_row.get("submitted");
    let exam_avg: f64 = exam_row.get("avg_score");

    let telegram_row = sqlx::query(
        r#"
        SELECT COUNT(*)::bigint AS total,
               COUNT(DISTINCT COALESCE(sender_telegram_id, chat_id))::bigint AS unique_senders,
               MAX(received_at) AS last_at
        FROM telegram_messages
        "#,
    )
    .fetch_one(&state.pool)
    .await?;
    let tg_last: Option<chrono::DateTime<chrono::Utc>> = telegram_row.get("last_at");

    Ok(Json(json!({
        "ok": true,
        "analytics": {
            "study": {
                "totalUsers": summary.total_users,
                "activeUsers": summary.active_users,
                "totalSeconds": summary.total_seconds,
                "totalMinutes": round_minutes(summary.total_seconds as f64),
                "avgMinutesAll": avg_all,
                "avgMinutesActive": avg_active,
                "topUser": top_user,
                "users": users,
            },
            "daily": daily,
            "reports": {
                "byStatus": reports_by_status,
                "byCategory": reports_by_category,
            },
            "questions": {
                "byLevel": questions_by_level,
                "bySubject": questions_by_subject,
            },
            "flashcards": {
                "bySubject": flashcards_by_subject,
            },
            "usersByLevel": users_by_level,
            "exams": {
                "total": exam_total,
                "submitted": exam_submitted,
                "avgScorePercent": (exam_avg * 100.0).round() / 100.0,
            },
            "telegram": {
                "totalMessages": telegram_row.get::<i64, _>("total"),
                "uniqueSenders": telegram_row.get::<i64, _>("unique_senders"),
                "lastMessageAt": tg_last.map(|v| v.to_rfc3339()),
            },
        }
    })))
}

#[derive(Debug, Deserialize)]
pub struct ReportsQuery {
    pub status: Option<String>,
    pub limit: Option<i64>,
}

pub async fn list_reports(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<ReportsQuery>,
) -> Result<Json<Value>, AppError> {
    require_admin(&state, &headers).await?;
    let status = query
        .status
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && *s != "all");
    if let Some(status) = status
        && !ALLOWED_STATUSES.contains(&status)
    {
        return Err(AppError::BadRequest("وضعیت گزارش نامعتبر است".into()));
    }
    let limit = query.limit.unwrap_or(200).clamp(1, 500);

    let rows = sqlx::query(
        r#"
        SELECT id::text AS id,
               'feedback' AS source,
               category,
               body,
               status,
               created_at,
               related_entity_type AS content_type,
               related_entity_id AS content_id,
               user_id::text AS user_id,
               telegram_user_id,
               chat_id,
               (SELECT COUNT(*)::bigint FROM feedback_messages m WHERE m.thread_id = t.id) AS message_count
        FROM feedback_threads t
        WHERE ($1::text IS NULL OR status = $1)
        UNION ALL
        SELECT c.id::text,
               'content_report',
               CASE WHEN c.target_type = 'question' THEN 'question_report' ELSE 'content_issue' END,
               c.details,
               c.status,
               c.created_at,
               c.target_type,
               c.target_id,
               c.user_id::text,
               u.telegram_user_id,
               u.telegram_user_id,
               0::bigint
        FROM content_reports c
        LEFT JOIN users u ON u.id = c.user_id
        WHERE ($1::text IS NULL OR c.status = $1)
        ORDER BY created_at DESC
        LIMIT $2
        "#,
    )
    .bind(status)
    .bind(limit)
    .fetch_all(&state.pool)
    .await?;

    let reports: Vec<Value> = rows
        .into_iter()
        .map(|row| {
            let created_at: chrono::DateTime<chrono::Utc> = row.get("created_at");
            json!({
                "id": row.get::<String, _>("id"),
                "source": row.get::<String, _>("source"),
                "category": row.get::<String, _>("category"),
                "body": row.get::<String, _>("body"),
                "status": row.get::<String, _>("status"),
                "createdAt": created_at.to_rfc3339(),
                "contentType": row.get::<Option<String>, _>("content_type"),
                "contentId": row.get::<Option<String>, _>("content_id"),
                "userId": row.get::<Option<String>, _>("user_id"),
                "telegramUserId": row.get::<Option<i64>, _>("telegram_user_id"),
                "chatId": row.get::<Option<i64>, _>("chat_id"),
                "messageCount": row.get::<i64, _>("message_count"),
            })
        })
        .collect();

    Ok(Json(json!({ "ok": true, "reports": reports })))
}

pub async fn list_report_messages(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<Json<Value>, AppError> {
    require_admin(&state, &headers).await?;
    let thread_id =
        Uuid::parse_str(&id).map_err(|_| AppError::NotFound("گفتگو پیدا نشد".into()))?;

    let exists: Option<Uuid> = sqlx::query_scalar("SELECT id FROM feedback_threads WHERE id = $1")
        .bind(thread_id)
        .fetch_optional(&state.pool)
        .await?;
    if exists.is_none() {
        return Err(AppError::NotFound("گفتگو پیدا نشد".into()));
    }

    let rows = sqlx::query(
        r#"
        SELECT id::text AS id, author_kind, author_id, body, is_internal_note, created_at
        FROM feedback_messages
        WHERE thread_id = $1
        ORDER BY created_at ASC
        "#,
    )
    .bind(thread_id)
    .fetch_all(&state.pool)
    .await?;

    let messages: Vec<Value> = rows
        .into_iter()
        .map(|row| {
            let created_at: chrono::DateTime<chrono::Utc> = row.get("created_at");
            json!({
                "id": row.get::<String, _>("id"),
                "authorKind": row.get::<String, _>("author_kind"),
                "authorId": row.get::<Option<String>, _>("author_id"),
                "body": row.get::<String, _>("body"),
                "isInternalNote": row.get::<bool, _>("is_internal_note"),
                "createdAt": created_at.to_rfc3339(),
            })
        })
        .collect();

    Ok(Json(json!({ "ok": true, "messages": messages })))
}

#[derive(Debug, Deserialize)]
pub struct StatusRequest {
    pub status: String,
}

pub async fn update_report_status(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(payload): Json<StatusRequest>,
) -> Result<Json<Value>, AppError> {
    require_admin(&state, &headers).await?;
    let status = payload.status.trim();
    if !ALLOWED_STATUSES.contains(&status) {
        return Err(AppError::BadRequest("وضعیت گزارش نامعتبر است".into()));
    }
    let report_id =
        Uuid::parse_str(&id).map_err(|_| AppError::NotFound("گزارش پیدا نشد".into()))?;

    let updated = sqlx::query(
        "UPDATE feedback_threads SET status = $2, updated_at = NOW() WHERE id = $1 RETURNING id",
    )
    .bind(report_id)
    .bind(status)
    .fetch_optional(&state.pool)
    .await?;

    if updated.is_none() {
        let updated_content =
            sqlx::query("UPDATE content_reports SET status = $2 WHERE id = $1 RETURNING id")
                .bind(report_id)
                .bind(status)
                .fetch_optional(&state.pool)
                .await?;
        if updated_content.is_none() {
            return Err(AppError::NotFound("گزارش پیدا نشد".into()));
        }
    }

    Ok(Json(json!({ "ok": true, "status": status })))
}

#[derive(Debug, Deserialize)]
pub struct ReplyRequest {
    #[serde(rename = "reply")]
    pub reply: Option<String>,
    #[serde(rename = "body")]
    pub body: Option<String>,
    #[serde(rename = "internalNote")]
    pub internal_note: Option<bool>,
}

pub async fn reply_to_report(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(payload): Json<ReplyRequest>,
) -> Result<Json<Value>, AppError> {
    let actor = require_admin(&state, &headers).await?;
    let text = payload
        .reply
        .or(payload.body)
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
        .ok_or_else(|| AppError::BadRequest("متن پاسخ الزامی است".into()))?;
    let text: String = text.chars().take(4000).collect();
    let internal = payload.internal_note.unwrap_or(false);

    let thread_id =
        Uuid::parse_str(&id).map_err(|_| AppError::NotFound("گفتگو پیدا نشد".into()))?;
    let thread =
        sqlx::query("SELECT chat_id, telegram_user_id, status FROM feedback_threads WHERE id = $1")
            .bind(thread_id)
            .fetch_optional(&state.pool)
            .await?
            .ok_or_else(|| AppError::NotFound("گفتگو پیدا نشد".into()))?;

    let chat_id = thread
        .get::<Option<i64>, _>("chat_id")
        .or(thread.get::<Option<i64>, _>("telegram_user_id"));

    if internal {
        sqlx::query(
            r#"
            INSERT INTO feedback_messages (id, thread_id, author_kind, author_id, body, is_internal_note)
            VALUES ($1, $2, 'admin', $3, $4, TRUE)
            "#,
        )
        .bind(Uuid::new_v4())
        .bind(thread_id)
        .bind(&actor.label)
        .bind(&text)
        .execute(&state.pool)
        .await?;

        sqlx::query("UPDATE feedback_threads SET updated_at = NOW() WHERE id = $1")
            .bind(thread_id)
            .execute(&state.pool)
            .await?;

        return Ok(Json(json!({ "ok": true, "internal": true })));
    }

    let chat_id =
        chat_id.ok_or_else(|| AppError::BadRequest("این گفتگو مقصد تلگرام ندارد".into()))?;
    let token = state
        .config
        .telegram_bot_token
        .as_deref()
        .ok_or_else(|| AppError::Internal("TELEGRAM_BOT_TOKEN configured نیست".into()))?;

    let result = state
        .telegram
        .send_message(token, chat_id, &text, None)
        .await;
    let (status, delivered_id) = match result {
        Ok(message_id) => ("sent".to_string(), message_id),
        Err(()) => ("delivery_uncertain".to_string(), None),
    };
    let ok = status == "sent";

    sqlx::query(
        r#"
        INSERT INTO feedback_messages (id, thread_id, author_kind, author_id, body, is_internal_note)
        VALUES ($1, $2, 'admin', $3, $4, FALSE)
        "#,
    )
    .bind(Uuid::new_v4())
    .bind(thread_id)
    .bind(&actor.label)
    .bind(&text)
    .execute(&state.pool)
    .await?;

    if ok {
        sqlx::query(
            r#"
            UPDATE feedback_threads
            SET status = CASE WHEN status IN ('new', 'triaged', 'open', 'pending', 'in_progress', 'waiting_for_user')
                              THEN 'answered' ELSE status END,
                updated_at = NOW()
            WHERE id = $1
            "#,
        )
        .bind(thread_id)
        .execute(&state.pool)
        .await?;
    } else {
        sqlx::query("UPDATE feedback_threads SET updated_at = NOW() WHERE id = $1")
            .bind(thread_id)
            .execute(&state.pool)
            .await?;
    }

    Ok(Json(json!({
        "ok": ok,
        "status": status,
        "telegramMessageId": delivered_id,
    })))
}

#[derive(Debug, Deserialize)]
pub struct LimitQuery {
    pub limit: Option<i64>,
}

pub async fn list_telegram_messages(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<LimitQuery>,
) -> Result<Json<Value>, AppError> {
    require_admin(&state, &headers).await?;
    let limit = query.limit.unwrap_or(100).clamp(1, 500);

    let rows = sqlx::query(
        r#"
        SELECT id, update_id, message_id, chat_id, sender_telegram_id, sender_username,
               sender_name, kind, text, received_at
        FROM telegram_messages
        ORDER BY received_at DESC, id DESC
        LIMIT $1
        "#,
    )
    .bind(limit)
    .fetch_all(&state.pool)
    .await?;

    let messages: Vec<Value> = rows
        .into_iter()
        .map(|row| {
            let received_at: chrono::DateTime<chrono::Utc> = row.get("received_at");
            json!({
                "id": row.get::<i64, _>("id"),
                "updateId": row.get::<i64, _>("update_id"),
                "messageId": row.get::<Option<i64>, _>("message_id"),
                "chatId": row.get::<Option<i64>, _>("chat_id"),
                "senderTelegramId": row.get::<Option<i64>, _>("sender_telegram_id"),
                "senderUsername": row.get::<Option<String>, _>("sender_username"),
                "senderName": row.get::<Option<String>, _>("sender_name"),
                "kind": row.get::<String, _>("kind"),
                "text": row.get::<String, _>("text"),
                "receivedAt": received_at.to_rfc3339(),
            })
        })
        .collect();

    Ok(Json(json!({ "ok": true, "messages": messages })))
}

async fn read_setting<T: for<'de> Deserialize<'de>>(
    state: &AppState,
    key: &str,
) -> Result<Option<T>, AppError> {
    let value: Option<Value> = sqlx::query_scalar("SELECT value FROM app_settings WHERE key = $1")
        .bind(key)
        .fetch_optional(&state.pool)
        .await?;
    Ok(value.and_then(|v| serde_json::from_value(v).ok()))
}

async fn load_settings(state: &AppState) -> Result<Value, AppError> {
    let welcome = read_setting::<String>(state, "welcome_message")
        .await?
        .unwrap_or_else(|| {
            "به ربات آموزش کنکور مدیریت خوش آمدید. برای شروع مطالعه، تست‌زنی و مرور فلش‌کارت‌ها دکمهٔ زیر را بزنید.".to_string()
        });
    let goal_questions = read_setting::<i64>(state, "default_daily_goal_questions")
        .await?
        .unwrap_or(20);
    let goal_cards = read_setting::<i64>(state, "default_daily_goal_cards")
        .await?
        .unwrap_or(15);

    Ok(json!({
        "welcomeMessage": welcome,
        "defaultDailyGoalQuestions": goal_questions,
        "defaultDailyGoalCards": goal_cards,
    }))
}

pub async fn get_settings(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, AppError> {
    require_admin(&state, &headers).await?;
    let settings = load_settings(&state).await?;
    Ok(Json(json!({ "ok": true, "settings": settings })))
}

#[derive(Debug, Deserialize)]
pub struct UpdateSettingsRequest {
    #[serde(rename = "welcomeMessage")]
    pub welcome_message: Option<String>,
    #[serde(rename = "defaultDailyGoalQuestions")]
    pub default_daily_goal_questions: Option<i64>,
    #[serde(rename = "defaultDailyGoalCards")]
    pub default_daily_goal_cards: Option<i64>,
}

pub async fn update_settings(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<UpdateSettingsRequest>,
) -> Result<Json<Value>, AppError> {
    let actor = require_admin(&state, &headers).await?;
    let mut tx = state.pool.begin().await?;

    if let Some(welcome) = payload.welcome_message {
        let welcome = welcome.trim().to_string();
        let len = welcome.chars().count();
        if !(5..=2000).contains(&len) {
            return Err(AppError::BadRequest(
                "متن خوش‌آمد باید بین ۵ تا ۲۰۰۰ نویسه باشد".into(),
            ));
        }
        upsert_setting(&mut tx, "welcome_message", json!(welcome), &actor.label).await?;
    }

    if let Some(goal) = payload.default_daily_goal_questions {
        if !(1..=500).contains(&goal) {
            return Err(AppError::BadRequest(
                "هدف پیش‌فرض سؤال باید بین ۱ تا ۵۰۰ باشد".into(),
            ));
        }
        upsert_setting(
            &mut tx,
            "default_daily_goal_questions",
            json!(goal),
            &actor.label,
        )
        .await?;
    }

    if let Some(goal) = payload.default_daily_goal_cards {
        if !(1..=500).contains(&goal) {
            return Err(AppError::BadRequest(
                "هدف پیش‌فرض کارت باید بین ۱ تا ۵۰۰ باشد".into(),
            ));
        }
        upsert_setting(
            &mut tx,
            "default_daily_goal_cards",
            json!(goal),
            &actor.label,
        )
        .await?;
    }

    tx.commit().await?;

    let settings = load_settings(&state).await?;
    Ok(Json(json!({ "ok": true, "settings": settings })))
}

async fn upsert_setting(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    key: &str,
    value: Value,
    updated_by: &str,
) -> Result<(), AppError> {
    sqlx::query(
        r#"
        INSERT INTO app_settings (key, value, updated_by, updated_at)
        VALUES ($1, $2, $3, NOW())
        ON CONFLICT (key) DO UPDATE SET
            value = EXCLUDED.value,
            updated_by = EXCLUDED.updated_by,
            updated_at = NOW()
        "#,
    )
    .bind(key)
    .bind(value)
    .bind(updated_by)
    .execute(&mut **tx)
    .await?;
    Ok(())
}

/// Webhook diagnostics for operators; never returns the bot token.
pub async fn telegram_webhook_info(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, AppError> {
    require_admin(&state, &headers).await?;
    let token = state
        .config
        .telegram_bot_token
        .as_deref()
        .ok_or_else(|| AppError::Internal("TELEGRAM_BOT_TOKEN configured نیست".into()))?;

    let endpoint = format!(
        "{}/bot{token}/getWebhookInfo",
        state.telegram.api_base().trim_end_matches('/')
    );
    let response = state.http.get(&endpoint).send().await.map_err(|e| {
        tracing::warn!(
            error_type = "telegram_webhook_info_failed",
            timed_out = e.is_timeout(),
            "getWebhookInfo failed"
        );
        AppError::Internal("ارتباط با تلگرام برقرار نشد".into())
    })?;
    let data: Value = response
        .json()
        .await
        .map_err(|_| AppError::Internal("پاسخ تلگرام قابل خواندن نبود".into()))?;
    if data.get("ok").and_then(Value::as_bool) != Some(true) {
        tracing::warn!(
            error_type = "telegram_webhook_info_rejected",
            error_code = data.get("error_code").and_then(|v| v.as_i64()),
            "Telegram getWebhookInfo returned not ok"
        );
        return Err(AppError::Internal(
            "دریافت اطلاعات وب‌هوک از تلگرام ناموفق بود".into(),
        ));
    }

    let result = data.get("result").cloned().unwrap_or(Value::Null);
    Ok(Json(json!({
        "ok": true,
        "info": {
            "url": result.get("url").cloned().unwrap_or(json!("")),
            "pendingUpdateCount": result.get("pending_update_count").cloned().unwrap_or(json!(0)),
            "lastErrorDate": result.get("last_error_date").cloned().unwrap_or(Value::Null),
            "lastErrorMessage": result.get("last_error_message").cloned().unwrap_or(Value::Null),
        }
    })))
}

pub async fn set_telegram_webhook(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, AppError> {
    require_admin(&state, &headers).await?;
    let token = state
        .config
        .telegram_bot_token
        .as_deref()
        .ok_or_else(|| AppError::Internal("TELEGRAM_BOT_TOKEN configured نیست".into()))?;
    let base_url = state
        .config
        .public_base_url
        .as_deref()
        .ok_or_else(|| AppError::BadRequest("PUBLIC_BASE_URL تنظیم نشده است".into()))?;
    let webhook_url = format!("{}/api/telegram/webhook", base_url.trim_end_matches('/'));

    let mut body = json!({ "url": webhook_url });
    if let Some(secret) = state.config.telegram_webhook_secret.as_deref() {
        body["secret_token"] = json!(secret);
    }

    let endpoint = format!(
        "{}/bot{token}/setWebhook",
        state.telegram.api_base().trim_end_matches('/')
    );
    let response = state
        .http
        .post(&endpoint)
        .json(&body)
        .send()
        .await
        .map_err(|e| {
            tracing::warn!(
                error_type = "telegram_set_webhook_failed",
                timed_out = e.is_timeout(),
                "setWebhook failed"
            );
            AppError::Internal("ارتباط با تلگرام برقرار نشد".into())
        })?;
    let data: Value = response
        .json()
        .await
        .map_err(|_| AppError::Internal("پاسخ تلگرام قابل خواندن نبود".into()))?;
    if data.get("ok").and_then(Value::as_bool) != Some(true) {
        return Err(AppError::BadRequest("تنظیم وب‌هوک تلگرام ناموفق بود".into()));
    }
    Ok(Json(json!({ "ok": true, "url": webhook_url })))
}

#[derive(Debug, Deserialize)]
pub struct BroadcastRequest {
    #[serde(rename = "text")]
    pub text: Option<String>,
    #[serde(rename = "dryRun")]
    pub dry_run: Option<bool>,
    #[serde(rename = "limit")]
    pub limit: Option<i64>,
}

/// Sends an admin announcement to every user that has a Telegram chat id.
/// `dryRun` returns only the recipient count; no message is sent.
pub async fn broadcast_message(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<BroadcastRequest>,
) -> Result<Json<Value>, AppError> {
    let actor = require_admin(&state, &headers).await?;
    let text = payload
        .text
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
        .ok_or_else(|| AppError::BadRequest("متن پیام همگانی الزامی است".into()))?;
    let text: String = text.chars().take(4000).collect();
    let dry_run = payload.dry_run.unwrap_or(false);
    let limit = payload.limit.map(|v| v.clamp(1, 5000) as usize);

    let mut recipients: Vec<i64> = sqlx::query_scalar(
        "SELECT telegram_user_id FROM users WHERE telegram_user_id IS NOT NULL ORDER BY telegram_user_id",
    )
    .fetch_all(&state.pool)
    .await?;
    if let Some(limit) = limit {
        recipients.truncate(limit);
    }
    let total = recipients.len();

    if dry_run {
        tracing::info!(
            actor = %actor.label,
            total,
            "broadcast dry run"
        );
        return Ok(Json(json!({
            "ok": true,
            "dryRun": true,
            "total": total,
            "sent": 0,
            "failed": 0,
        })));
    }

    let token = state
        .config
        .telegram_bot_token
        .as_deref()
        .ok_or_else(|| AppError::Internal("TELEGRAM_BOT_TOKEN configured نیست".into()))?;

    let mut sent = 0usize;
    let mut failed = 0usize;
    for chat_id in recipients.iter() {
        // The shared TelegramSender rate-limits every send, so the broadcast
        // loop no longer needs its own fixed sleep.
        match state
            .telegram
            .send_message(token, *chat_id, &text, None)
            .await
        {
            Ok(_) => sent += 1,
            Err(()) => failed += 1,
        }
    }

    tracing::info!(
        actor = %actor.label,
        total,
        sent,
        failed,
        "broadcast finished"
    );

    Ok(Json(json!({
        "ok": failed == 0,
        "dryRun": false,
        "total": total,
        "sent": sent,
        "failed": failed,
    })))
}
