mod admin;
mod auth;
mod cache;
mod common;
mod config;
mod database;
mod exams;
mod flashcards;
mod fsrs;
mod importer;
mod league;
mod practice_keys;
mod questions;
mod ratelimit;
mod reminders;
mod reports;
mod selections;
mod telegram;
mod users;

use axum::{
    Json, Router,
    extract::{Request, State},
    http::{StatusCode, header},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{get, post, put},
};
use serde_json::json;
use sqlx::PgPool;
use std::{net::SocketAddr, path::PathBuf, sync::Arc, time::Duration};
use tower_http::{
    compression::CompressionLayer,
    cors::CorsLayer,
    services::{ServeDir, ServeFile},
    trace::TraceLayer,
};

use config::AppConfig;

#[derive(Clone)]
pub struct AppState {
    pub config: AppConfig,
    pub pool: PgPool,
    pub http: reqwest::Client,
    pub telegram: Arc<telegram::TelegramSender>,
    pub(crate) client_keys: Arc<practice_keys::ClientKeyStore>,
    pub cache: Arc<cache::ResponseCache>,
    pub auth_limiter: Arc<ratelimit::RateLimiter>,
    pub write_limiter: Arc<ratelimit::RateLimiter>,
}

/// Never let the SPA fallback answer for a missing `/assets/*` file with
/// index.html: a 200 HTML response for a `.js` URL can be cached by the edge
/// and keep the app broken after a deploy.
async fn guard_missing_assets(req: Request, next: Next) -> Response {
    let path = req.uri().path().to_string();
    let mut response = next.run(req).await;
    if path.starts_with("/assets/") {
        let is_html = response
            .headers()
            .get(header::CONTENT_TYPE)
            .and_then(|value| value.to_str().ok())
            .map(|value| value.starts_with("text/html"))
            .unwrap_or(false);
        if is_html {
            return (
                StatusCode::NOT_FOUND,
                [
                    (header::CONTENT_TYPE, "text/plain; charset=utf-8"),
                    (header::CACHE_CONTROL, "no-store"),
                ],
                "Not Found",
            )
                .into_response();
        }
    }

    // Static Mini App assets: hashed bundles are immutable and safe to cache
    // for a year; HTML entry points must always revalidate so a new deploy is
    // picked up immediately. API responses manage their own headers.
    if !path.starts_with("/api/") && response.status() == StatusCode::OK {
        let cache_control = if path.starts_with("/assets/") {
            "public, max-age=31536000, immutable"
        } else if path == "/"
            || path.ends_with(".html")
            || path == "/sw.js"
            || path == "/manifest.webmanifest"
        {
            "no-cache"
        } else {
            "public, max-age=3600"
        };
        if !response.headers().contains_key(header::CACHE_CONTROL)
            && let Ok(value) = header::HeaderValue::from_str(cache_control)
        {
            response.headers_mut().insert(header::CACHE_CONTROL, value);
        }
    }
    response
}

async fn health(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    match sqlx::query("SELECT 1").execute(&state.pool).await {
        Ok(_) => (
            StatusCode::OK,
            Json(json!({ "ok": true, "status": "healthy", "service": "konkor-backend" })),
        ),
        Err(err) => {
            tracing::error!(error = %err, "health check failed");
            (
                StatusCode::SERVICE_UNAVAILABLE,
                Json(json!({ "ok": false, "status": "unhealthy", "service": "konkor-backend" })),
            )
        }
    }
}

async fn ready(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    let db_ok = sqlx::query("SELECT 1").execute(&state.pool).await.is_ok();
    if db_ok {
        (
            StatusCode::OK,
            Json(json!({ "ok": true, "status": "ready" })),
        )
    } else {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "ok": false, "status": "not_ready" })),
        )
    }
}

async fn shutdown_signal() {
    let ctrl_c = async {
        tokio::signal::ctrl_c()
            .await
            .expect("failed to install Ctrl+C handler");
    };

    #[cfg(unix)]
    let terminate = async {
        tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
            .expect("failed to install SIGTERM handler")
            .recv()
            .await;
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
    tracing::info!("shutdown signal received, draining connections");
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    dotenvy::dotenv().ok();

    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "konkor_backend=info,tower_http=info".into()),
        )
        .init();

    let cfg = AppConfig::from_env().map_err(|e| format!("configuration error: {e}"))?;
    let pool = database::connect_and_migrate(&cfg.database_url, cfg.max_db_connections).await?;

    let repo_root = PathBuf::from(std::env::var("REPO_ROOT").unwrap_or_else(|_| ".".to_string()));

    let http = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .build()?;

    let static_dir = PathBuf::from(&cfg.static_dir);
    let index_file = static_dir.join("index.html");
    let has_static = index_file.exists();
    if has_static {
        tracing::info!(dir = %static_dir.display(), "serving Mini App static assets");
    } else {
        tracing::warn!(dir = %static_dir.display(), "static index.html not found; API-only mode");
    }

    let client_keys = Arc::new(practice_keys::load_client_bank_keys(&repo_root));
    let telegram = Arc::new(telegram::TelegramSender::new(
        http.clone(),
        cfg.telegram_api_base.clone(),
        cfg.telegram_send_rate_per_sec,
        cfg.telegram_send_max_attempts,
    ));

    let state = Arc::new(AppState {
        config: cfg.clone(),
        pool,
        http,
        telegram,
        client_keys,
        cache: Arc::new(cache::ResponseCache::new(Duration::from_secs(300))),
        auth_limiter: Arc::new(ratelimit::RateLimiter::new(
            cfg.rate_limit_auth_per_min,
            Duration::from_secs(60),
        )),
        write_limiter: Arc::new(ratelimit::RateLimiter::new(
            cfg.rate_limit_write_per_min,
            Duration::from_secs(60),
        )),
    });

    let api = Router::new()
        .route("/health", get(health))
        .route("/ready", get(ready))
        .route("/api/health", get(health))
        .route("/api/telegram/webhook", post(telegram::handle_webhook))
        .route("/api/auth/telegram", post(users::auth_telegram))
        .route("/api/auth/demo", post(users::auth_demo))
        .route("/api/me", get(users::get_me))
        .route("/api/me/profile", put(users::update_profile))
        .route("/api/me/subjects", put(users::update_subjects))
        .route(
            "/api/exam-selection",
            get(selections::get_exam_selection).put(selections::save_exam_selection),
        )
        .route(
            "/api/course-selections",
            get(selections::get_course_selections).put(selections::save_course_selections),
        )
        .route("/api/audio/episodes", get(selections::list_audio_episodes))
        .route(
            "/api/exam-simulation",
            get(selections::list_exam_simulations),
        )
        .route(
            "/api/exam-simulation/{id}",
            get(selections::get_exam_simulation),
        )
        .route("/api/subjects", get(questions::list_subjects))
        .route("/api/majors", get(questions::list_majors))
        .route("/api/catalog", get(questions::list_catalog))
        .route("/api/questions", get(questions::list_questions))
        .route("/api/questions/{id}", get(questions::get_question))
        .route(
            "/api/practice/attempts",
            post(questions::create_practice_attempts),
        )
        .route(
            "/api/practice/answer",
            post(questions::submit_practice_answer),
        )
        .route("/api/exams", post(exams::create_exam))
        .route("/api/exams/{id}", get(exams::get_exam))
        .route("/api/exams/{id}/submit", post(exams::submit_exam))
        .route("/api/flashcards", get(flashcards::list_flashcards))
        .route(
            "/api/flashcards/{id}/review",
            post(flashcards::review_flashcard),
        )
        .route("/api/reports", post(reports::create_report))
        .route("/api/feedback", post(reports::create_feedback))
        .route("/api/league/activity", post(league::record_activity))
        .route("/api/league/leaderboard", get(league::leaderboard))
        .route(
            "/api/reminders",
            get(reminders::get_reminder).put(reminders::save_reminder),
        )
        .route("/api/reminders/test", post(reminders::test_reminder))
        .route("/api/admin/me", get(admin::me))
        .route("/api/admin/stats", get(admin::stats))
        .route("/api/admin/analytics", get(admin::analytics))
        .route("/api/admin/content-reports", get(admin::list_reports))
        .route("/api/admin/reports", get(admin::list_reports))
        .route(
            "/api/admin/reports/{id}/messages",
            get(admin::list_report_messages),
        )
        .route(
            "/api/admin/reports/{id}/reply",
            post(admin::reply_to_report),
        )
        .route(
            "/api/admin/reports/{id}/status",
            post(admin::update_report_status),
        )
        .route(
            "/api/admin/telegram-messages",
            get(admin::list_telegram_messages),
        )
        .route(
            "/api/admin/settings",
            get(admin::get_settings).put(admin::update_settings),
        )
        .route("/api/admin/broadcast", post(admin::broadcast_message))
        .route(
            "/api/admin/telegram/webhook-info",
            get(admin::telegram_webhook_info),
        )
        .route(
            "/api/admin/telegram/webhook/set",
            post(admin::set_telegram_webhook),
        )
        .with_state(state.clone())
        .layer(middleware::from_fn_with_state(
            state.clone(),
            ratelimit::rate_limit_middleware,
        ));

    let app = if has_static {
        let serve_dir = ServeDir::new(&static_dir).fallback(ServeFile::new(index_file));
        api.fallback_service(serve_dir)
    } else {
        api
    }
    .layer(middleware::from_fn(guard_missing_assets))
    .layer(CompressionLayer::new())
    .layer(TraceLayer::new_for_http())
    .layer(CorsLayer::permissive());

    let addr = SocketAddr::from(([0, 0, 0, 0], cfg.port));
    tracing::info!(
        port = cfg.port,
        env = %cfg.app_env,
        telegram_configured = cfg.telegram_bot_token.is_some(),
        "konkor-backend listening"
    );

    let listener = tokio::net::TcpListener::bind(addr).await?;

    // Content import runs in the background AFTER the port is bound, so the
    // platform health check passes immediately even when the first import of
    // the multi-megabyte question banks takes several minutes.
    let import_state = state.clone();
    tokio::spawn(async move {
        match importer::import_if_needed(&import_state.pool, &repo_root).await {
            Ok(summary) if !summary.skipped => {
                import_state.cache.invalidate_all();
                tracing::info!(
                    levels = summary.levels,
                    subjects = summary.subjects,
                    majors = summary.majors,
                    major_subjects = summary.major_subjects,
                    arshad = summary.arshad_imported,
                    arshad_corrupt_skipped = summary.arshad_corrupt_skipped,
                    phd = summary.phd_imported,
                    phd_corrupt_skipped = summary.phd_corrupt_skipped,
                    flashcards = summary.flashcards_imported,
                    flashcards_skipped = summary.flashcards_skipped,
                    "bootstrap content import completed"
                );
            }
            Ok(_) => tracing::info!("content already imported; skipping bootstrap import"),
            Err(err) => {
                tracing::error!(error = %err, "bootstrap content import failed");
            }
        }
    });

    // Hourly housekeeping: expire stale practice attempt tickets and drop
    // stale cache/limiter entries so memory stays bounded over long uptimes.
    let cleanup_state = state.clone();
    tokio::spawn(async move {
        let mut ticker = tokio::time::interval(Duration::from_secs(3600));
        ticker.tick().await; // first tick fires immediately; skip it
        loop {
            ticker.tick().await;
            match sqlx::query("DELETE FROM practice_attempts WHERE expires_at < NOW()")
                .execute(&cleanup_state.pool)
                .await
            {
                Ok(result) => {
                    if result.rows_affected() > 0 {
                        tracing::info!(
                            deleted = result.rows_affected(),
                            "expired practice attempts cleaned"
                        );
                    }
                }
                Err(err) => tracing::warn!(error = %err, "practice attempt cleanup failed"),
            }
            cleanup_state.cache.cleanup();
            cleanup_state.auth_limiter.cleanup();
            cleanup_state.write_limiter.cleanup();
        }
    });

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await?;

    Ok(())
}
