use std::env;

#[derive(Clone, Debug)]
pub struct AppConfig {
    pub app_env: String,
    pub port: u16,
    pub database_url: String,
    pub max_db_connections: u32,
    pub rate_limit_write_per_min: u32,
    pub rate_limit_auth_per_min: u32,
    pub telegram_bot_token: Option<String>,
    pub telegram_webhook_secret: Option<String>,
    pub telegram_api_base: String,
    pub telegram_send_rate_per_sec: u32,
    pub telegram_send_max_attempts: u32,
    pub public_base_url: Option<String>,
    pub session_secret: String,
    pub static_dir: String,
    pub allow_demo_auth: bool,
    pub admin_telegram_ids: Vec<i64>,
    pub admin_telegram_usernames: Vec<String>,
    pub admin_api_token: Option<String>,
}

/// Only plain environment names are accepted. Altare sets `ALTARE_ENV` to a
/// base64 blob of the whole environment; treating that as the environment name
/// both broke production gates and could leak secrets through logs.
fn sanitize_app_env(raw: &str) -> Option<String> {
    match raw.trim().to_lowercase().as_str() {
        "production" | "prod" => Some("production".to_string()),
        "staging" | "stage" => Some("staging".to_string()),
        "development" | "dev" | "local" => Some("development".to_string()),
        _ => None,
    }
}

impl AppConfig {
    pub fn from_env() -> Result<Self, String> {
        let public_base_url = env::var("PUBLIC_BASE_URL")
            .or_else(|_| env::var("ALTARE_URL"))
            .ok()
            .map(|v| v.trim().trim_end_matches('/').to_string())
            .filter(|v| !v.is_empty());

        let explicit_env = env::var("APP_ENV")
            .ok()
            .and_then(|raw| sanitize_app_env(&raw))
            .or_else(|| {
                env::var("ALTARE_ENV")
                    .ok()
                    .and_then(|raw| sanitize_app_env(&raw))
            });
        let app_env = explicit_env.unwrap_or_else(|| {
            let looks_public = public_base_url
                .as_deref()
                .map(|url| {
                    url.starts_with("https://")
                        && !url.contains("localhost")
                        && !url.contains("127.0.0.1")
                })
                .unwrap_or(false);
            if looks_public {
                "production".to_string()
            } else {
                "development".to_string()
            }
        });

        let port: u16 = env::var("PORT")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(8080);

        let database_url =
            env::var("DATABASE_URL").map_err(|_| "DATABASE_URL is required".to_string())?;

        // The Altare Managed PostgreSQL instance has 256 MB RAM and a shared
        // CPU. Each pooled connection costs backend memory, so the default is
        // kept small (8) and the hard ceiling is 24 instead of 40. Raise it
        // only after watching connection waits in the logs.
        let max_db_connections: u32 = env::var("DB_MAX_CONNECTIONS")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(8)
            .clamp(2, 24);

        // Per-client application rate limits (fixed 60-second window).
        // Writes are keyed per authenticated user so a shared carrier IP never
        // throttles a class; auth attempts are keyed per IP.
        let rate_limit_write_per_min: u32 = env::var("RATE_LIMIT_WRITE_PER_MIN")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(300)
            .clamp(20, 5_000);
        let rate_limit_auth_per_min: u32 = env::var("RATE_LIMIT_AUTH_PER_MIN")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(60)
            .clamp(5, 1_000);

        let telegram_bot_token = env::var("TELEGRAM_BOT_TOKEN")
            .ok()
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty());

        let telegram_webhook_secret = env::var("TELEGRAM_WEBHOOK_SECRET")
            .ok()
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty());

        // Testability/self-hosted Bot API compatible endpoints. Production uses
        // the official https://api.telegram.org unless explicitly overridden.
        let telegram_api_base = env::var("TELEGRAM_API_BASE")
            .ok()
            .map(|v| v.trim().trim_end_matches('/').to_string())
            .filter(|v| !v.is_empty())
            .unwrap_or_else(|| "https://api.telegram.org".to_string());

        // Telegram allows ~30 outgoing messages per second per bot. Staying at
        // 25 leaves headroom for admin replies and broadcast retries.
        let telegram_send_rate_per_sec: u32 = env::var("TELEGRAM_SEND_RATE_PER_SEC")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(25)
            .clamp(1, 30);

        let telegram_send_max_attempts: u32 = env::var("TELEGRAM_SEND_MAX_ATTEMPTS")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(5)
            .clamp(1, 10);

        let session_secret = env::var("SESSION_SECRET")
            .ok()
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty())
            .unwrap_or_else(|| {
                if app_env == "production" {
                    // Fallback derived safely only if missing isn't allowed; log warning at boot
                    String::new()
                } else {
                    "dev-only-session-secret-change-in-production".to_string()
                }
            });

        if app_env == "production" && session_secret.is_empty() {
            return Err("SESSION_SECRET is required in production".to_string());
        }

        let static_dir = env::var("STATIC_DIR").unwrap_or_else(|_| "apps/miniapp".to_string());

        let allow_demo_auth = env::var("ALLOW_DEMO_AUTH")
            .ok()
            .map(|v| v == "1" || v.eq_ignore_ascii_case("true"))
            .unwrap_or(false)
            && app_env != "production";

        // The owner account (@Rera101) is always an admin, even when the
        // environment variable is missing or overridden. Extra numeric ids can
        // be listed in ADMIN_TELEGRAM_IDS.
        let mut admin_telegram_ids: Vec<i64> = vec![345_648_482];
        if let Ok(raw) = env::var("ADMIN_TELEGRAM_IDS") {
            admin_telegram_ids.extend(
                raw.split(|c: char| c == ',' || c == ';' || c.is_whitespace())
                    .filter_map(|part| part.trim().parse::<i64>().ok())
                    .filter(|id| *id > 0),
            );
        }
        admin_telegram_ids.sort_unstable();
        admin_telegram_ids.dedup();

        let mut admin_telegram_usernames: Vec<String> = vec!["rera101".to_string()];
        if let Ok(raw) = env::var("ADMIN_TELEGRAM_USERNAMES") {
            admin_telegram_usernames.extend(
                raw.split(|c: char| c == ',' || c == ';' || c.is_whitespace())
                    .map(|part| part.trim().trim_start_matches('@').to_lowercase())
                    .filter(|name| !name.is_empty()),
            );
        }
        admin_telegram_usernames.sort();
        admin_telegram_usernames.dedup();

        let admin_api_token = env::var("ADMIN_API_TOKEN")
            .ok()
            .map(|v| v.trim().to_string())
            .filter(|v| v.len() >= 16);

        Ok(Self {
            app_env,
            port,
            database_url,
            max_db_connections,
            rate_limit_write_per_min,
            rate_limit_auth_per_min,
            telegram_bot_token,
            telegram_webhook_secret,
            telegram_api_base,
            telegram_send_rate_per_sec,
            telegram_send_max_attempts,
            public_base_url,
            session_secret,
            static_dir,
            allow_demo_auth,
            admin_telegram_ids,
            admin_telegram_usernames,
            admin_api_token,
        })
    }
}
