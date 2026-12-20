use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::Arc;

use crate::{
    auth::constant_time_eq_str,
    common::AppError,
    AppState,
};

const DEFAULT_WELCOME: &str = "به ربات آموزش کنکور مدیریت خوش آمدید. برای شروع مطالعه، تست‌زنی و مرور فلش‌کارت‌ها دکمهٔ زیر را بزنید.";

#[derive(Debug, Deserialize)]
pub struct TelegramUpdate {
    pub update_id: i64,
    pub message: Option<TelegramMessage>,
    #[serde(rename = "edited_message")]
    pub edited_message: Option<TelegramMessage>,
    #[serde(flatten)]
    pub raw: Value,
}

#[derive(Debug, Deserialize)]
pub struct TelegramMessage {
    pub message_id: Option<i64>,
    pub from: Option<TelegramFrom>,
    pub chat: TelegramChat,
    pub text: Option<String>,
    pub caption: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct TelegramFrom {
    pub id: i64,
    pub username: Option<String>,
    pub first_name: Option<String>,
    pub last_name: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct TelegramChat {
    pub id: i64,
}

/// Sends a Telegram message. Never logs the request URL because it contains the bot token.
/// Returns the Telegram message id when available; `Err(())` means delivery is uncertain/failed.
pub async fn send_message(
    http: &reqwest::Client,
    token: &str,
    chat_id: i64,
    text: &str,
    reply_markup: Option<Value>,
) -> Result<Option<i64>, ()> {
    let mut body = json!({ "chat_id": chat_id, "text": text });
    if let Some(markup) = reply_markup {
        body["reply_markup"] = markup;
    }
    let endpoint = format!("https://api.telegram.org/bot{token}/sendMessage");
    let response = match http.post(&endpoint).json(&body).send().await {
        Ok(resp) => resp,
        Err(err) => {
            tracing::warn!(
                error_type = "telegram_send_failed",
                timed_out = err.is_timeout(),
                "failed to call Telegram sendMessage"
            );
            return Err(());
        }
    };
    let data: Value = match response.json().await {
        Ok(v) => v,
        Err(_) => return Err(()),
    };
    if data.get("ok").and_then(Value::as_bool) == Some(true) {
        Ok(data
            .get("result")
            .and_then(|r| r.get("message_id"))
            .and_then(Value::as_i64))
    } else {
        tracing::warn!(error_type = "telegram_send_rejected", "Telegram rejected sendMessage");
        Err(())
    }
}

async fn load_welcome_message(state: &AppState) -> String {
    let value: Option<Value> = sqlx::query_scalar(
        "SELECT value FROM app_settings WHERE key = 'welcome_message'",
    )
    .fetch_optional(&state.pool)
    .await
    .ok()
    .flatten();
    value
        .and_then(|v| serde_json::from_value::<String>(v).ok())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| DEFAULT_WELCOME.to_string())
}

pub async fn handle_webhook(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(update): Json<TelegramUpdate>,
) -> Result<(StatusCode, Json<Value>), AppError> {
    // Require webhook secret header whenever configured (always configured in production).
    if let Some(expected) = state.config.telegram_webhook_secret.as_deref() {
        let got = headers
            .get("x-telegram-bot-api-secret-token")
            .and_then(|v| v.to_str().ok())
            .unwrap_or("");
        if !constant_time_eq_str(expected, got) {
            return Err(AppError::Forbidden("هدر Secret وب‌هوک نامعتبر است".into()));
        }
    }

    let (incoming, edit) = if let Some(msg) = update.message {
        (Some(msg), false)
    } else if let Some(msg) = update.edited_message {
        (Some(msg), true)
    } else {
        (None, false)
    };
    let update_type = if edit {
        "edited_message"
    } else if incoming.is_some() {
        "message"
    } else {
        "other"
    };

    // Idempotency guard: ignore duplicate Telegram update deliveries.
    let inserted = sqlx::query(
        r#"
        INSERT INTO telegram_updates (update_id, update_type, processed)
        VALUES ($1, $2, TRUE)
        ON CONFLICT (update_id) DO NOTHING
        "#,
    )
    .bind(update.update_id)
    .bind(update_type)
    .execute(&state.pool)
    .await?
    .rows_affected();

    if inserted == 0 {
        return Ok((StatusCode::OK, Json(json!({ "ok": true, "duplicate": true }))));
    }

    if let Some(msg) = incoming {
        let text = msg
            .text
            .clone()
            .or_else(|| msg.caption.clone())
            .unwrap_or_default();
        let sender_id = msg.from.as_ref().map(|f| f.id);
        let sender_username = msg.from.as_ref().and_then(|f| f.username.clone());
        let sender_name = msg.from.as_ref().and_then(|f| {
            let full = format!(
                "{} {}",
                f.first_name.clone().unwrap_or_default(),
                f.last_name.clone().unwrap_or_default()
            )
            .trim()
            .to_string();
            if full.is_empty() {
                None
            } else {
                Some(full)
            }
        });

        // Archive every inbound message so the operator can read it in the admin panel.
        let kind = if edit { "edited_message" } else { "message" };
        if let Err(err) = sqlx::query(
            r#"
            INSERT INTO telegram_messages (
                update_id, message_id, chat_id, sender_telegram_id,
                sender_username, sender_name, kind, text, raw_update
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            "#,
        )
        .bind(update.update_id)
        .bind(msg.message_id)
        .bind(msg.chat.id)
        .bind(sender_id)
        .bind(sender_username)
        .bind(sender_name)
        .bind(kind)
        .bind(&text)
        .bind(&update.raw)
        .execute(&state.pool)
        .await
        {
            tracing::warn!(error = %err, "failed to archive telegram message");
        }

        if !edit && (text.starts_with("/start") || text.starts_with("/help")) {
            let token_opt = state.config.telegram_bot_token.clone();
            let base_url = state.config.public_base_url.clone();
            let http = state.http.clone();
            let chat_id = msg.chat.id;
            let welcome = load_welcome_message(&state).await;

            // Respond fast to Telegram; send reply message asynchronously.
            tokio::spawn(async move {
                if let Some(token) = token_opt {
                    let reply_markup = base_url.as_deref().map(|url| {
                        json!({
                            "inline_keyboard": [[{
                                "text": "ورود به آموزش کنکور مدیریت",
                                "web_app": { "url": url }
                            }]]
                        })
                    });
                    if send_message(&http, &token, chat_id, &welcome, reply_markup)
                        .await
                        .is_err()
                    {
                        tracing::warn!(error_type = "telegram_start_reply_failed", "failed to send /start reply");
                    }
                }
            });
        }
    }

    Ok((StatusCode::OK, Json(json!({ "ok": true }))))
}
