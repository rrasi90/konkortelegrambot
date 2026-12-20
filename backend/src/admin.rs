use axum::{
    extract::{Path, Query, State},
    http::HeaderMap,
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::sync::Arc;
use uuid::Uuid;

use crate::{
    auth::{constant_time_eq_str, extract_session_from_headers},
    common::AppError,
    telegram,
    AppState,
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
/// 1) optional `x-admin-token` matching `ADMIN_API_TOKEN` (min 16 chars), or
/// 2) a valid session whose Telegram user id is listed in `ADMIN_TELEGRAM_IDS`.
/// When neither is configured every admin route returns 403.
pub fn require_admin(state: &AppState, headers: &HeaderMap) -> Result<AdminActor, AppError> {
    if let Some(expected) = state.config.admin_api_token.as_deref() {
        if let Some(got) = headers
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
    }

    let session = extract_session_from_headers(headers, &state.config.session_secret)?;
    if state.config.admin_telegram_ids.contains(&session.tgid) {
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
    let actor = require_admin(&state, &headers)?;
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
    require_admin(&state, &headers)?;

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
    let threads_new: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM feedback_threads WHERE status = 'new'",
    )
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
    require_admin(&state, &headers)?;
    let status = query
        .status
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && *s != "all");
    if let Some(status) = status {
        if !ALLOWED_STATUSES.contains(&status) {
            return Err(AppError::BadRequest("وضعیت گزارش نامعتبر است".into()));
        }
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
    require_admin(&state, &headers)?;
    let thread_id = Uuid::parse_str(&id)
        .map_err(|_| AppError::NotFound("گفتگو پیدا نشد".into()))?;

    let exists: Option<Uuid> =
        sqlx::query_scalar("SELECT id FROM feedback_threads WHERE id = $1")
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
    require_admin(&state, &headers)?;
    let status = payload.status.trim();
    if !ALLOWED_STATUSES.contains(&status) {
        return Err(AppError::BadRequest("وضعیت گزارش نامعتبر است".into()));
    }
    let report_id = Uuid::parse_str(&id)
        .map_err(|_| AppError::NotFound("گزارش پیدا نشد".into()))?;

    let updated = sqlx::query(
        "UPDATE feedback_threads SET status = $2, updated_at = NOW() WHERE id = $1 RETURNING id",
    )
    .bind(report_id)
    .bind(status)
    .fetch_optional(&state.pool)
    .await?;

    if updated.is_none() {
        let updated_content = sqlx::query(
            "UPDATE content_reports SET status = $2 WHERE id = $1 RETURNING id",
        )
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
    let actor = require_admin(&state, &headers)?;
    let text = payload
        .reply
        .or(payload.body)
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
        .ok_or_else(|| AppError::BadRequest("متن پاسخ الزامی است".into()))?;
    let text: String = text.chars().take(4000).collect();
    let internal = payload.internal_note.unwrap_or(false);

    let thread_id = Uuid::parse_str(&id)
        .map_err(|_| AppError::NotFound("گفتگو پیدا نشد".into()))?;
    let thread = sqlx::query(
        "SELECT chat_id, telegram_user_id, status FROM feedback_threads WHERE id = $1",
    )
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

    let chat_id = chat_id
        .ok_or_else(|| AppError::BadRequest("این گفتگو مقصد تلگرام ندارد".into()))?;
    let token = state
        .config
        .telegram_bot_token
        .as_deref()
        .ok_or_else(|| AppError::Internal("TELEGRAM_BOT_TOKEN configured نیست".into()))?;

    let result = telegram::send_message(&state.http, token, chat_id, &text, None).await;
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
    require_admin(&state, &headers)?;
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
    let value: Option<Value> =
        sqlx::query_scalar("SELECT value FROM app_settings WHERE key = $1")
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
    require_admin(&state, &headers)?;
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
    let actor = require_admin(&state, &headers)?;
    let mut tx = state.pool.begin().await?;

    if let Some(welcome) = payload.welcome_message {
        let welcome = welcome.trim().to_string();
        let len = welcome.chars().count();
        if len < 5 || len > 2000 {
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
    require_admin(&state, &headers)?;
    let token = state
        .config
        .telegram_bot_token
        .as_deref()
        .ok_or_else(|| AppError::Internal("TELEGRAM_BOT_TOKEN configured نیست".into()))?;

    let endpoint = format!("https://api.telegram.org/bot{token}/getWebhookInfo");
    let response = state
        .http
        .get(&endpoint)
        .send()
        .await
        .map_err(|e| {
            tracing::warn!(error_type = "telegram_webhook_info_failed", timed_out = e.is_timeout(), "getWebhookInfo failed");
            AppError::Internal("ارتباط با تلگرام برقرار نشد".into())
        })?;
    let data: Value = response
        .json()
        .await
        .map_err(|_| AppError::Internal("پاسخ تلگرام قابل خواندن نبود".into()))?;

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
    require_admin(&state, &headers)?;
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

    let endpoint = format!("https://api.telegram.org/bot{token}/setWebhook");
    let response = state
        .http
        .post(&endpoint)
        .json(&body)
        .send()
        .await
        .map_err(|e| {
            tracing::warn!(error_type = "telegram_set_webhook_failed", timed_out = e.is_timeout(), "setWebhook failed");
            AppError::Internal("ارتباط با تلگرام برقرار نشد".into())
        })?;
    let data: Value = response
        .json()
        .await
        .map_err(|_| AppError::Internal("پاسخ تلگرام قابل خواندن نبود".into()))?;
    if data.get("ok").and_then(Value::as_bool) != Some(true) {
        return Err(AppError::BadRequest(
            "تنظیم وب‌هوک تلگرام ناموفق بود".into(),
        ));
    }
    Ok(Json(json!({ "ok": true, "url": webhook_url })))
}
