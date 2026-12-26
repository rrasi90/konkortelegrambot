use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::Arc;
use std::time::Duration;
use tokio::time::Instant;

use crate::{
    auth::constant_time_eq_str,
    common::AppError,
    AppState,
};

const DEFAULT_WELCOME: &str = "به ربات آموزش کنکور مدیریت خوش آمدید. برای شروع مطالعه، تست‌زنی و مرور فلش‌کارت‌ها دکمهٔ زیر را بزنید.";
const REMINDER_TEXT: &str = "⏰ یادآور روزانه\n\nبرای اینکه مرور امروز از یادت نرود، از داخل مینی‌اپ وارد تنظیمات شو، ساعت مطالعه روزانه را انتخاب کن و یک زمان ثابت برای یادآور بگذار. یک زمان ثابت مثل ۲۱:۰۰ عادت‌سازی را ساده‌تر می‌کند.";
const ADMIN_DENIED_TEXT: &str = "این بخش فقط برای مدیر سامانه است.";

fn fa_digits(value: i64) -> String {
    value
        .to_string()
        .chars()
        .map(|c| match c {
            '0' => '۰',
            '1' => '۱',
            '2' => '۲',
            '3' => '۳',
            '4' => '۴',
            '5' => '۵',
            '6' => '۶',
            '7' => '۷',
            '8' => '۸',
            '9' => '۹',
            other => other,
        })
        .collect()
}

fn is_admin_sender(
    state: &AppState,
    sender_id: Option<i64>,
    username: Option<&str>,
) -> bool {
    if let Some(id) = sender_id {
        if state.config.admin_telegram_ids.contains(&id) {
            return true;
        }
    }
    if let Some(name) = username {
        let normalized = name.trim().trim_start_matches('@').to_lowercase();
        if !normalized.is_empty()
            && state
                .config
                .admin_telegram_usernames
                .iter()
                .any(|admin| admin.eq_ignore_ascii_case(&normalized))
        {
            return true;
        }
    }
    false
}

async fn load_admin_bot_summary(state: &AppState) -> Option<String> {
    let users: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users")
        .fetch_one(&state.pool)
        .await
        .ok()?;
    let open_threads: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM feedback_threads WHERE status NOT IN ('resolved','closed','rejected')",
    )
    .fetch_one(&state.pool)
    .await
    .unwrap_or(0);
    let open_reports: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM content_reports WHERE status NOT IN ('resolved','closed','rejected')",
    )
    .fetch_one(&state.pool)
    .await
    .unwrap_or(0);
    Some(format!(
        "📊 داشبورد مدیریت\n\nکاربران: {}\nگفتگوهای باز: {}\nگزارش‌های باز: {}\n\nبرای دیدن آمار، نمودارها و رسیدگی به گزارش‌ها و اعتراض‌ها دکمهٔ زیر را بزنید.",
        fa_digits(users),
        fa_digits(open_threads),
        fa_digits(open_reports)
    ))
}

#[derive(Debug, Deserialize)]
pub struct TelegramUpdate {
    pub update_id: i64,
    pub message: Option<TelegramMessage>,
    #[serde(rename = "edited_message")]
    pub edited_message: Option<TelegramMessage>,
    #[serde(rename = "callback_query")]
    pub callback_query: Option<TelegramCallbackQuery>,
    #[serde(flatten)]
    pub raw: Value,
}

#[derive(Debug, Deserialize)]
pub struct TelegramCallbackQuery {
    pub id: String,
    pub data: Option<String>,
    pub message: Option<TelegramCallbackMessage>,
}

#[derive(Debug, Deserialize)]
pub struct TelegramCallbackMessage {
    pub chat: TelegramChat,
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

/// Process-wide rate-limited Telegram sender.
///
/// Telegram enforces roughly 30 outgoing messages per second per bot and
/// returns HTTP 429 with `parameters.retry_after` when the limit is exceeded.
/// A single sender shared through `AppState` serialises all outbound sends
/// into evenly spaced slots and retries transient failures.
pub struct TelegramSender {
    http: reqwest::Client,
    api_base: String,
    rate_per_sec: u32,
    max_attempts: u32,
    next_slot: tokio::sync::Mutex<Instant>,
}

impl TelegramSender {
    pub fn new(
        http: reqwest::Client,
        api_base: String,
        rate_per_sec: u32,
        max_attempts: u32,
    ) -> Self {
        Self {
            http,
            api_base: api_base.trim_end_matches('/').to_string(),
            rate_per_sec: rate_per_sec.max(1),
            max_attempts: max_attempts.max(1),
            next_slot: tokio::sync::Mutex::new(Instant::now()),
        }
    }

    pub fn api_base(&self) -> &str {
        &self.api_base
    }

    async fn wait_for_slot(&self) {
        let min_interval = Duration::from_secs_f64(1.0 / self.rate_per_sec as f64);
        let scheduled = {
            let mut next = self.next_slot.lock().await;
            let now = Instant::now();
            let slot = if *next > now { *next } else { now };
            *next = slot + min_interval;
            slot
        };
        let now = Instant::now();
        if scheduled > now {
            tokio::time::sleep(scheduled - now).await;
        }
    }

    async fn defer_all(&self, delay: Duration) {
        let target = Instant::now() + delay;
        let mut next = self.next_slot.lock().await;
        if *next < target {
            *next = target;
        }
    }

    /// Sends a Telegram message. Never logs the request URL because it contains
    /// the bot token. Returns the Telegram message id when available; `Err(())`
    /// means delivery failed after bounded retries.
    pub async fn send_message(
        &self,
        token: &str,
        chat_id: i64,
        text: &str,
        reply_markup: Option<Value>,
    ) -> Result<Option<i64>, ()> {
        let mut body = json!({ "chat_id": chat_id, "text": text });
        if let Some(markup) = reply_markup {
            body["reply_markup"] = markup;
        }
        let endpoint = format!("{}/bot{token}/sendMessage", self.api_base);

        for attempt in 1..=self.max_attempts {
            self.wait_for_slot().await;
            let response = match self.http.post(&endpoint).json(&body).send().await {
                Ok(resp) => resp,
                Err(err) => {
                    tracing::warn!(
                        error_type = "telegram_send_failed",
                        timed_out = err.is_timeout(),
                        attempt = attempt,
                        "failed to call Telegram sendMessage"
                    );
                    if attempt < self.max_attempts {
                        sleep_backoff(attempt).await;
                        continue;
                    }
                    return Err(());
                }
            };

            let status = response.status();
            if status.as_u16() == 429 {
                let data: Value = response.json().await.unwrap_or(Value::Null);
                let retry_after = data
                    .pointer("/parameters/retry_after")
                    .and_then(Value::as_i64)
                    .unwrap_or(1)
                    .clamp(1, 60) as u64;
                tracing::warn!(
                    error_type = "telegram_rate_limited",
                    retry_after_secs = retry_after,
                    attempt = attempt,
                    "Telegram sendMessage rate limited"
                );
                self.defer_all(Duration::from_secs(retry_after)).await;
                if attempt < self.max_attempts {
                    continue;
                }
                return Err(());
            }

            if status.is_server_error() {
                tracing::warn!(
                    error_type = "telegram_send_server_error",
                    status = status.as_u16(),
                    attempt = attempt,
                    "Telegram sendMessage server error"
                );
                if attempt < self.max_attempts {
                    sleep_backoff(attempt).await;
                    continue;
                }
                return Err(());
            }

            let data: Value = match response.json().await {
                Ok(v) => v,
                Err(_) => {
                    if attempt < self.max_attempts {
                        sleep_backoff(attempt).await;
                        continue;
                    }
                    return Err(());
                }
            };

            if data.get("ok").and_then(Value::as_bool) == Some(true) {
                return Ok(data
                    .get("result")
                    .and_then(|r| r.get("message_id"))
                    .and_then(Value::as_i64));
            }

            tracing::warn!(
                error_type = "telegram_send_rejected",
                status = status.as_u16(),
                "Telegram rejected sendMessage"
            );
            return Err(());
        }
        Err(())
    }
}

async fn sleep_backoff(attempt: u32) {
    let delay_ms = 250u64.saturating_mul(1u64 << (attempt.saturating_sub(1)).min(4));
    tokio::time::sleep(Duration::from_millis(delay_ms.min(5000))).await;
}

async fn answer_callback_query(
    http: &reqwest::Client,
    api_base: &str,
    token: &str,
    callback_id: &str,
) {
    let endpoint = format!("{}/bot{token}/answerCallbackQuery", api_base.trim_end_matches('/'));
    let result = http
        .post(&endpoint)
        .json(&json!({ "callback_query_id": callback_id }))
        .send()
        .await;
    if let Err(err) = result {
        tracing::warn!(
            error_type = "telegram_answer_callback_failed",
            timed_out = err.is_timeout(),
            "failed to call Telegram answerCallbackQuery"
        );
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

    // Inline keyboard buttons (callback_query) never include `message` at the
    // top level; handle them before the message branch so the reminder button
    // works in production webhook mode.
    if let Some(callback) = update.callback_query {
        if !edit {
            let kind = "other";
            if let Err(err) = sqlx::query(
                r#"
                INSERT INTO telegram_messages (
                    update_id, message_id, chat_id, sender_telegram_id,
                    sender_username, sender_name, kind, text, raw_update
                )
                VALUES ($1, NULL, $2, NULL, NULL, NULL, $3, $4, $5)
                "#,
            )
            .bind(update.update_id)
            .bind(callback.message.as_ref().map(|m| m.chat.id))
            .bind(kind)
            .bind(format!("callback:{}", callback.data.clone().unwrap_or_default()))
            .bind(&update.raw)
            .execute(&state.pool)
            .await
            {
                tracing::warn!(error = %err, "failed to archive telegram callback");
            }
        }

        if callback.data.as_deref() == Some("reminder_info") {
            if let Some(chat_id) = callback.message.as_ref().map(|m| m.chat.id) {
                let state_bg = state.clone();
                let callback_id = callback.id.clone();
                tokio::spawn(async move {
                    let Some(token) = state_bg.config.telegram_bot_token.clone() else {
                        return;
                    };
                    answer_callback_query(
                        &state_bg.http,
                        &state_bg.config.telegram_api_base,
                        &token,
                        &callback_id,
                    )
                    .await;
                    let reply_markup = state_bg.config.public_base_url.clone().map(|url| {
                        json!({
                            "inline_keyboard": [[{
                                "text": "باز کردن تنظیمات",
                                "web_app": { "url": url }
                            }]]
                        })
                    });
                    if state_bg
                        .telegram
                        .send_message(&token, chat_id, REMINDER_TEXT, reply_markup)
                        .await
                        .is_err()
                    {
                        tracing::warn!(
                            error_type = "telegram_reminder_reply_failed",
                            "failed to send reminder reply"
                        );
                    }
                });
            }
        }
        return Ok((StatusCode::OK, Json(json!({ "ok": true }))));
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
        .bind(sender_username.clone())
        .bind(sender_name)
        .bind(kind)
        .bind(&text)
        .bind(&update.raw)
        .execute(&state.pool)
        .await
        {
            tracing::warn!(error = %err, "failed to archive telegram message");
        }

        let is_reminder = text.starts_with("/reminder");
        let normalized_text = text.trim().to_lowercase();
        let is_admin_command = normalized_text == "admin"
            || normalized_text == "/admin"
            || normalized_text.starts_with("/admin ")
            || normalized_text.starts_with("/admin@");
        if !edit && is_admin_command {
            let sender_is_admin =
                is_admin_sender(&state, sender_id, sender_username.as_deref());
            let chat_id = msg.chat.id;
            let state_bg = state.clone();
            tokio::spawn(async move {
                let Some(token) = state_bg.config.telegram_bot_token.clone() else {
                    return;
                };
                if sender_is_admin {
                    let summary = load_admin_bot_summary(&state_bg).await;
                    let reply_text = summary.unwrap_or_else(|| {
                        "📊 داشبورد مدیریت\n\nبرای دیدن آمار و گزارش‌ها دکمهٔ زیر را بزنید."
                            .to_string()
                    });
                    let reply_markup = state_bg.config.public_base_url.clone().map(|url| {
                        json!({
                            "inline_keyboard": [[{
                                "text": "باز کردن داشبورد مدیریت",
                                "web_app": {
                                    "url": format!("{}?startapp=admin", url.trim_end_matches('/'))
                                }
                            }]]
                        })
                    });
                    if state_bg
                        .telegram
                        .send_message(&token, chat_id, &reply_text, reply_markup)
                        .await
                        .is_err()
                    {
                        tracing::warn!(
                            error_type = "telegram_admin_reply_failed",
                            "failed to send admin dashboard reply"
                        );
                    }
                } else if state_bg
                    .telegram
                    .send_message(&token, chat_id, ADMIN_DENIED_TEXT, None)
                    .await
                    .is_err()
                {
                    tracing::warn!(
                        error_type = "telegram_admin_denied_failed",
                        "failed to send admin denial reply"
                    );
                }
            });
            return Ok((StatusCode::OK, Json(json!({ "ok": true }))));
        }
        if !edit
            && (text.starts_with("/start")
                || text.starts_with("/help")
                || is_reminder)
        {
            let chat_id = msg.chat.id;
            let state_bg = state.clone();

            // Respond fast to Telegram; answerCallbackQuery, DB lookups and the
            // outbound reply all happen asynchronously after the ACK.
            tokio::spawn(async move {
                let Some(token) = state_bg.config.telegram_bot_token.clone() else {
                    return;
                };
                let reply_text = if is_reminder {
                    REMINDER_TEXT.to_string()
                } else {
                    load_welcome_message(&state_bg).await
                };
                let reply_markup = state_bg.config.public_base_url.clone().map(|url| {
                    json!({
                        "inline_keyboard": [[{
                            "text": if is_reminder { "باز کردن تنظیمات" } else { "ورود به آموزش کنکور مدیریت" },
                            "web_app": { "url": url }
                        }]]
                    })
                });
                if state_bg
                    .telegram
                    .send_message(&token, chat_id, &reply_text, reply_markup)
                    .await
                    .is_err()
                {
                    tracing::warn!(error_type = "telegram_start_reply_failed", "failed to send bot reply");
                }
            });
        }
    }

    Ok((StatusCode::OK, Json(json!({ "ok": true }))))
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::extract::State as AxumState;
    use axum::http::StatusCode as AxumStatus;
    use axum::response::IntoResponse;
    use axum::Router;
    use std::collections::VecDeque;
    use std::sync::Mutex;

    #[derive(Clone)]
    struct MockState {
        calls: Arc<Mutex<Vec<(std::time::Instant, Value)>>>,
        responses: Arc<Mutex<VecDeque<(u16, Value)>>>,
        default_ok: bool,
    }

    async fn mock_handler(
        AxumState(mock): AxumState<MockState>,
        Json(body): Json<Value>,
    ) -> impl IntoResponse {
        mock.calls
            .lock()
            .unwrap()
            .push((std::time::Instant::now(), body));
        let next = mock.responses.lock().unwrap().pop_front();
        match next {
            Some((code, body)) => (
                AxumStatus::from_u16(code).unwrap(),
                Json(body),
            ),
            None if mock.default_ok => (
                AxumStatus::OK,
                Json(json!({ "ok": true, "result": { "message_id": 100 } })),
            ),
            None => (
                AxumStatus::BAD_REQUEST,
                Json(json!({ "ok": false, "error_code": 400 })),
            ),
        }
    }

    async fn spawn_mock(mock: MockState) -> (String, tokio::task::JoinHandle<()>) {
        let app = Router::new().fallback(mock_handler).with_state(mock);
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let handle = tokio::spawn(async move {
            let _ = axum::serve(listener, app).await;
        });
        (format!("http://{addr}"), handle)
    }

    fn client() -> reqwest::Client {
        reqwest::Client::builder()
            .timeout(Duration::from_secs(5))
            .build()
            .unwrap()
    }

    #[tokio::test]
    async fn retries_after_rate_limit() {
        let mock = MockState {
            calls: Arc::new(Mutex::new(Vec::new())),
            responses: Arc::new(Mutex::new(VecDeque::from([(
                429,
                json!({
                    "ok": false,
                    "error_code": 429,
                    "parameters": { "retry_after": 1 }
                }),
            )]))),
            default_ok: true,
        };
        let (base, handle) = spawn_mock(mock.clone()).await;
        let sender = TelegramSender::new(client(), base, 30, 3);
        let result = sender.send_message("test-token", 123, "hello", None).await;
        assert_eq!(result, Ok(Some(100)));
        assert_eq!(mock.calls.lock().unwrap().len(), 2);
        handle.abort();
    }

    #[tokio::test]
    async fn does_not_retry_permanent_rejection() {
        let mock = MockState {
            calls: Arc::new(Mutex::new(Vec::new())),
            responses: Arc::new(Mutex::new(VecDeque::new())),
            default_ok: false,
        };
        let (base, handle) = spawn_mock(mock.clone()).await;
        let sender = TelegramSender::new(client(), base, 30, 3);
        let result = sender.send_message("test-token", 123, "hello", None).await;
        assert!(result.is_err());
        assert_eq!(mock.calls.lock().unwrap().len(), 1);
        handle.abort();
    }

    #[tokio::test]
    async fn retries_after_server_error() {
        let mock = MockState {
            calls: Arc::new(Mutex::new(Vec::new())),
            responses: Arc::new(Mutex::new(VecDeque::from([(
                500,
                json!({ "ok": false, "error_code": 500 }),
            )]))),
            default_ok: true,
        };
        let (base, handle) = spawn_mock(mock.clone()).await;
        let sender = TelegramSender::new(client(), base, 30, 2);
        let result = sender.send_message("test-token", 123, "hello", None).await;
        assert_eq!(result, Ok(Some(100)));
        assert_eq!(mock.calls.lock().unwrap().len(), 2);
        handle.abort();
    }

    #[tokio::test]
    async fn rate_limits_concurrent_burst() {
        let mock = MockState {
            calls: Arc::new(Mutex::new(Vec::new())),
            responses: Arc::new(Mutex::new(VecDeque::new())),
            default_ok: true,
        };
        let (base, handle) = spawn_mock(mock.clone()).await;
        let sender = TelegramSender::new(client(), base, 5, 1);
        let (a, b, c) = tokio::join!(
            sender.send_message("test-token", 1, "one", None),
            sender.send_message("test-token", 2, "two", None),
            sender.send_message("test-token", 3, "three", None),
        );
        assert!(a.is_ok() && b.is_ok() && c.is_ok());
        let calls = mock.calls.lock().unwrap();
        assert_eq!(calls.len(), 3);
        let gap = calls
            .iter()
            .map(|(ts, _)| *ts)
            .max()
            .unwrap()
            .duration_since(calls.iter().map(|(ts, _)| *ts).min().unwrap());
        assert!(
            gap >= Duration::from_millis(300),
            "expected rate-limited slots, got gap {gap:?}"
        );
        handle.abort();
    }
}
