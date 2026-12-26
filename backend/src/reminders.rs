use axum::{extract::State, http::HeaderMap, Json};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::Arc;

use crate::{
    auth::extract_session_from_headers,
    common::AppError,
    AppState,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReminderSettings {
    pub enabled: bool,
    #[serde(rename = "timeLocal")]
    pub time_local: String,
    pub timezone: String,
    pub weekdays: Vec<i64>,
    #[serde(rename = "quietStart")]
    pub quiet_start: String,
    #[serde(rename = "quietEnd")]
    pub quiet_end: String,
    #[serde(rename = "onlyWhenDue")]
    pub only_when_due: bool,
}

fn is_valid_time(value: &str) -> bool {
    let bytes = value.as_bytes();
    if bytes.len() != 5 || bytes[2] != b':' {
        return false;
    }
    let hh = value[0..2].parse::<u32>().ok();
    let mm = value[3..5].parse::<u32>().ok();
    matches!((hh, mm), (Some(h), Some(m)) if h < 24 && m < 60)
}

fn is_valid_timezone(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 64
        && value
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '/' | '_' | '-' | '+'))
}

pub async fn get_reminder(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, AppError> {
    let session = extract_session_from_headers(&headers, &state.config.session_secret)?;
    let pref: Option<Value> = sqlx::query_scalar(
        "SELECT reminder_pref FROM user_settings WHERE user_id = $1",
    )
    .bind(session.uid)
    .fetch_optional(&state.pool)
    .await?;

    let reminder = pref.and_then(|value| {
        if value.as_object().map(|o| o.is_empty()).unwrap_or(true) {
            None
        } else {
            Some(value)
        }
    });

    Ok(Json(json!({ "ok": true, "reminder": reminder })))
}

pub async fn save_reminder(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<ReminderSettings>,
) -> Result<Json<Value>, AppError> {
    let session = extract_session_from_headers(&headers, &state.config.session_secret)?;

    if !is_valid_time(&payload.time_local) {
        return Err(AppError::BadRequest(
            "ساعت یادآور باید به شکل HH:MM باشد".into(),
        ));
    }
    if !is_valid_time(&payload.quiet_start) || !is_valid_time(&payload.quiet_end) {
        return Err(AppError::BadRequest("ساعات سکوت نامعتبر است".into()));
    }
    if !is_valid_timezone(payload.timezone.trim()) {
        return Err(AppError::BadRequest("منطقهٔ زمانی معتبر نیست".into()));
    }

    let mut weekdays: Vec<i64> = payload
        .weekdays
        .into_iter()
        .filter(|d| (0..=6).contains(d))
        .collect();
    weekdays.sort_unstable();
    weekdays.dedup();
    if weekdays.is_empty() {
        return Err(AppError::BadRequest(
            "حداقل یک روز ارسال انتخاب کن".into(),
        ));
    }

    let normalized = ReminderSettings {
        enabled: payload.enabled,
        time_local: payload.time_local,
        timezone: payload.timezone.trim().to_string(),
        weekdays,
        quiet_start: payload.quiet_start,
        quiet_end: payload.quiet_end,
        only_when_due: payload.only_when_due,
    };
    let value = serde_json::to_value(&normalized)
        .map_err(|e| AppError::Internal(e.to_string()))?;

    sqlx::query(
        r#"
        INSERT INTO user_settings (user_id, reminder_pref, reminder_enabled, reminder_time, updated_at)
        VALUES ($1, $2, $3, $4, NOW())
        ON CONFLICT (user_id) DO UPDATE SET
            reminder_pref = EXCLUDED.reminder_pref,
            reminder_enabled = EXCLUDED.reminder_enabled,
            reminder_time = EXCLUDED.reminder_time,
            updated_at = NOW()
        "#,
    )
    .bind(session.uid)
    .bind(&value)
    .bind(normalized.enabled)
    .bind(&normalized.time_local)
    .execute(&state.pool)
    .await?;

    Ok(Json(json!({ "ok": true, "reminder": value })))
}

pub async fn test_reminder(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, AppError> {
    let session = extract_session_from_headers(&headers, &state.config.session_secret)?;
    let token = state
        .config
        .telegram_bot_token
        .as_deref()
        .ok_or_else(|| AppError::Internal("توکن ربات تنظیم نشده است".into()))?;
    if session.tgid <= 0 {
        return Err(AppError::BadRequest(
            "فقط داخل تلگرام قابل آزمایش است".into(),
        ));
    }

    state
        .telegram
        .send_message(
            token,
            session.tgid,
            "این پیام آزمایشی یادآور آموزش کنکور مدیریت است. یادآور واقعی در ساعت انتخابی‌ات فرستاده می‌شود.",
            None,
        )
        .await
        .map_err(|_| AppError::Internal("ارسال پیام آزمایشی ناموفق بود".into()))?;

    Ok(Json(json!({ "ok": true })))
}
