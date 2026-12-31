use axum::{Json, extract::State, http::HeaderMap};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::sync::Arc;
use uuid::Uuid;

use crate::{
    AppState,
    auth::{
        SessionClaims, extract_session_from_headers, issue_session_token, verify_telegram_init_data,
    },
    common::AppError,
};

#[derive(Debug, Deserialize)]
pub struct TelegramAuthRequest {
    #[serde(rename = "initData")]
    pub init_data: String,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct UserRow {
    pub id: Uuid,
    pub telegram_user_id: i64,
    pub username: Option<String>,
    pub first_name: Option<String>,
    pub last_name: Option<String>,
    pub level_id: Option<String>,
    pub major_id: Option<String>,
    pub status: String,
}

pub async fn auth_telegram(
    State(state): State<Arc<AppState>>,
    Json(payload): Json<TelegramAuthRequest>,
) -> Result<Json<Value>, AppError> {
    let bot_token = state
        .config
        .telegram_bot_token
        .as_deref()
        .ok_or_else(|| AppError::Internal("TELEGRAM_BOT_TOKEN configured نیست".into()))?;

    let tg_user = verify_telegram_init_data(&payload.init_data, bot_token, 86_400)?;

    let user = sqlx::query_as::<_, UserRow>(
        r#"
        INSERT INTO users (id, telegram_user_id, username, first_name, last_name, language_code)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (telegram_user_id) DO UPDATE SET
            username = EXCLUDED.username,
            first_name = EXCLUDED.first_name,
            last_name = EXCLUDED.last_name,
            language_code = EXCLUDED.language_code,
            updated_at = NOW()
        RETURNING id, telegram_user_id, username, first_name, last_name, level_id, major_id, status
        "#,
    )
    .bind(Uuid::new_v4())
    .bind(tg_user.id)
    .bind(tg_user.username)
    .bind(tg_user.first_name)
    .bind(tg_user.last_name)
    .bind(tg_user.language_code)
    .fetch_one(&state.pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO user_settings (user_id, daily_goal_questions, daily_goal_cards)
        VALUES (
            $1,
            COALESCE((SELECT (value #>> '{}')::int FROM app_settings WHERE key = 'default_daily_goal_questions'), 20),
            COALESCE((SELECT (value #>> '{}')::int FROM app_settings WHERE key = 'default_daily_goal_cards'), 15)
        )
        ON CONFLICT (user_id) DO NOTHING
        "#,
    )
    .bind(user.id)
    .execute(&state.pool)
    .await?;

    let claims = SessionClaims {
        uid: user.id,
        tgid: user.telegram_user_id,
        exp: Utc::now().timestamp() + 7 * 86_400,
    };
    let token = issue_session_token(&claims, &state.config.session_secret)?;

    Ok(Json(json!({
        "ok": true,
        "token": token,
        "user": user
    })))
}

#[derive(Debug, Deserialize)]
pub struct TelegramDemoRequest {
    #[serde(rename = "deviceLabel")]
    #[allow(dead_code)]
    pub device_label: Option<String>,
}

/// Local-only demo login used by the Mini App when opened outside Telegram.
/// Disabled unless `ALLOW_DEMO_AUTH=1` and the environment is not production.
pub async fn auth_demo(
    State(state): State<Arc<AppState>>,
    Json(_payload): Json<TelegramDemoRequest>,
) -> Result<Json<Value>, AppError> {
    if !state.config.allow_demo_auth {
        return Err(AppError::Forbidden(
            "ورود آزمایشی در این محیط فعال نیست".into(),
        ));
    }

    let demo_tg_id: i64 = 900_000_000_001;
    let user = sqlx::query_as::<_, UserRow>(
        r#"
        INSERT INTO users (id, telegram_user_id, username, first_name, language_code)
        VALUES ($1, $2, 'demo_browser', 'کاربر آزمایشی', 'fa')
        ON CONFLICT (telegram_user_id) DO UPDATE SET
            updated_at = NOW()
        RETURNING id, telegram_user_id, username, first_name, last_name, level_id, major_id, status
        "#,
    )
    .bind(Uuid::new_v4())
    .bind(demo_tg_id)
    .fetch_one(&state.pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO user_settings (user_id, daily_goal_questions, daily_goal_cards)
        VALUES (
            $1,
            COALESCE((SELECT (value #>> '{}')::int FROM app_settings WHERE key = 'default_daily_goal_questions'), 20),
            COALESCE((SELECT (value #>> '{}')::int FROM app_settings WHERE key = 'default_daily_goal_cards'), 15)
        )
        ON CONFLICT (user_id) DO NOTHING
        "#,
    )
    .bind(user.id)
    .execute(&state.pool)
    .await?;

    let claims = SessionClaims {
        uid: user.id,
        tgid: user.telegram_user_id,
        exp: Utc::now().timestamp() + 7 * 86_400,
    };
    let token = issue_session_token(&claims, &state.config.session_secret)?;

    Ok(Json(json!({
        "ok": true,
        "token": token,
        "user": user
    })))
}

pub async fn get_me(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, AppError> {
    let session = extract_session_from_headers(&headers, &state.config.session_secret)?;
    let user = sqlx::query_as::<_, UserRow>(
        r#"
        SELECT id, telegram_user_id, username, first_name, last_name, level_id, major_id, status
        FROM users WHERE id = $1
        "#,
    )
    .bind(session.uid)
    .fetch_optional(&state.pool)
    .await?
    .ok_or_else(|| AppError::NotFound("کاربر یافت نشد".into()))?;

    let subjects: Vec<String> = sqlx::query_scalar(
        "SELECT subject_id FROM user_subjects WHERE user_id = $1 ORDER BY subject_id",
    )
    .bind(session.uid)
    .fetch_all(&state.pool)
    .await?;

    Ok(Json(json!({
        "ok": true,
        "user": user,
        "selectedSubjects": subjects
    })))
}

#[derive(Debug, Deserialize)]
pub struct UpdateProfileRequest {
    pub level_id: Option<String>,
    pub major_id: Option<String>,
}

pub async fn update_profile(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<UpdateProfileRequest>,
) -> Result<Json<Value>, AppError> {
    let session = extract_session_from_headers(&headers, &state.config.session_secret)?;
    let user = sqlx::query_as::<_, UserRow>(
        r#"
        UPDATE users
        SET level_id = COALESCE($2, level_id),
            major_id = COALESCE($3, major_id),
            updated_at = NOW()
        WHERE id = $1
        RETURNING id, telegram_user_id, username, first_name, last_name, level_id, major_id, status
        "#,
    )
    .bind(session.uid)
    .bind(payload.level_id)
    .bind(payload.major_id)
    .fetch_one(&state.pool)
    .await?;

    Ok(Json(json!({ "ok": true, "user": user })))
}

#[derive(Debug, Deserialize)]
pub struct UpdateSubjectsRequest {
    #[serde(rename = "subjectIds")]
    pub subject_ids: Vec<String>,
}

/// Updates selected subjects WITHOUT deleting any learning/exam/FSRS history.
pub async fn update_subjects(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<UpdateSubjectsRequest>,
) -> Result<Json<Value>, AppError> {
    let session = extract_session_from_headers(&headers, &state.config.session_secret)?;
    let subject_ids: Vec<String> = payload
        .subject_ids
        .iter()
        .take(50)
        .map(|sid| sid.trim().to_string())
        .filter(|sid| !sid.is_empty())
        .collect();

    let mut tx = state.pool.begin().await?;

    sqlx::query("DELETE FROM user_subjects WHERE user_id = $1")
        .bind(session.uid)
        .execute(&mut *tx)
        .await?;

    if !subject_ids.is_empty() {
        sqlx::query(
            r#"
            INSERT INTO user_subjects (user_id, subject_id)
            SELECT $1, s.id
            FROM unnest($2::text[]) AS t(subject_id)
            JOIN subjects s ON s.id = t.subject_id
            ON CONFLICT DO NOTHING
            "#,
        )
        .bind(session.uid)
        .bind(subject_ids.as_slice())
        .execute(&mut *tx)
        .await?;
    }

    let saved: Vec<String> = sqlx::query_scalar(
        "SELECT subject_id FROM user_subjects WHERE user_id = $1 ORDER BY subject_id",
    )
    .bind(session.uid)
    .fetch_all(&mut *tx)
    .await?;

    tx.commit().await?;

    Ok(Json(json!({ "ok": true, "selectedSubjects": saved })))
}
