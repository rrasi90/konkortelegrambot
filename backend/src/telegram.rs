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

#[derive(Debug, Deserialize)]
pub struct TelegramUpdate {
    pub update_id: i64,
    pub message: Option<TelegramMessage>,
}

#[derive(Debug, Deserialize)]
pub struct TelegramMessage {
    pub chat: TelegramChat,
    pub text: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct TelegramChat {
    pub id: i64,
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

    let update_type = if update.message.is_some() { "message" } else { "other" };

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

    if let Some(msg) = update.message {
        let text = msg.text.unwrap_or_default();
        if text.starts_with("/start") || text.starts_with("/help") {
            let token_opt = state.config.telegram_bot_token.clone();
            let base_url = state.config.public_base_url.clone();
            let http = state.http.clone();
            let chat_id = msg.chat.id;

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

                    let mut body = json!({
                        "chat_id": chat_id,
                        "text": "به ربات آموزش کنکور مدیریت خوش آمدید. برای شروع مطالعه، تست‌زنی و مرور فلش‌کارت‌ها دکمهٔ زیر را بزنید.",
                    });
                    if let Some(markup) = reply_markup {
                        body["reply_markup"] = markup;
                    }

                    let endpoint = format!("https://api.telegram.org/bot{token}/sendMessage");
                    if let Err(err) = http.post(&endpoint).json(&body).send().await {
                        // Never log the URL because it contains the bot token!
                        tracing::warn!(error_type = "telegram_send_failed", timed_out = err.is_timeout(), "failed to send /start reply");
                    }
                }
            });
        }
    }

    Ok((StatusCode::OK, Json(json!({ "ok": true }))))
}
