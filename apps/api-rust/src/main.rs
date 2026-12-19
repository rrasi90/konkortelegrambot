use axum::{
    extract::{Query, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use sqlx::{sqlite::SqlitePoolOptions, SqlitePool};
use std::{net::SocketAddr, sync::Arc};
use tower_http::{compression::CompressionLayer, cors::CorsLayer, trace::TraceLayer};

#[derive(Clone)]
struct AppState {
    pool: SqlitePool,
}

#[derive(Debug, thiserror::Error)]
enum AppError {
    #[error("database error: {0}")]
    Db(#[from] sqlx::Error),
    #[error("bad request: {0}")]
    BadRequest(String),
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, code, msg) = match self {
            AppError::Db(_) => (StatusCode::INTERNAL_SERVER_ERROR, "db_error", "خطای داخلی سرور".to_string()),
            AppError::BadRequest(m) => (StatusCode::BAD_REQUEST, "bad_request", m),
        };
        (
            status,
            Json(serde_json::json!({
                "error": { "code": code, "message": msg }
            })),
        )
            .into_response()
    }
}

#[derive(Serialize)]
struct HealthResponse {
    status: &'static str,
    service: &'static str,
}

async fn healthz() -> Json<HealthResponse> {
    Json(HealthResponse { status: "ok", service: "ael-api-rust" })
}

async fn readyz(State(state): State<Arc<AppState>>) -> Result<Json<HealthResponse>, AppError> {
    sqlx::query("SELECT 1").execute(&state.pool).await?;
    Ok(Json(HealthResponse { status: "ready", service: "ael-api-rust" }))
}

#[derive(Deserialize)]
struct SearchParams {
    q: String,
    subject_id: Option<String>,
    limit: Option<i64>,
}

#[derive(Serialize, sqlx::FromRow)]
struct SearchHit {
    id: String,
    subject_id: String,
    stem: String,
}

fn normalize_persian(input: &str) -> String {
    input
        .replace('\u{064A}', "\u{06CC}") // Arabic Yeh -> Persian Yeh
        .replace('\u{0643}', "\u{06A9}") // Arabic Kaf -> Persian Kaf
        .replace('\u{200C}', " ")        // ZWNJ -> space for token matching
        .trim()
        .to_lowercase()
}

async fn search_questions(
    State(state): State<Arc<AppState>>,
    Query(params): Query<SearchParams>,
) -> Result<Json<Vec<SearchHit>>, AppError> {
    let norm = normalize_persian(&params.q);
    if norm.is_empty() {
        return Err(AppError::BadRequest("عبارت جست‌وجو خالی است".into()));
    }
    let limit = params.limit.unwrap_or(20).clamp(1, 50);

    let hits = match params.subject_id {
        Some(subject_id) => {
            sqlx::query_as::<_, SearchHit>(
                r#"
                SELECT q.id, q.subject_id, q.stem
                FROM questions_fts f
                JOIN questions q ON q.rowid = f.rowid
                WHERE questions_fts MATCH ?1
                  AND q.visible_public = 1
                  AND q.key_status = 'verified'
                  AND q.subject_id = ?2
                ORDER BY f.rank
                LIMIT ?3
                "#,
            )
            .bind(norm)
            .bind(subject_id)
            .bind(limit)
            .fetch_all(&state.pool)
            .await?
        }
        None => {
            sqlx::query_as::<_, SearchHit>(
                r#"
                SELECT q.id, q.subject_id, q.stem
                FROM questions_fts f
                JOIN questions q ON q.rowid = f.rowid
                WHERE questions_fts MATCH ?1
                  AND q.visible_public = 1
                  AND q.key_status = 'verified'
                ORDER BY f.rank
                LIMIT ?2
                "#,
            )
            .bind(norm)
            .bind(limit)
            .fetch_all(&state.pool)
            .await?
        }
    };

    Ok(Json(hits))
}

#[derive(Deserialize)]
struct CreateReportRequest {
    target_type: String,
    target_id: String,
    reason: String,
    details: String,
    context_ref: Option<String>,
}

async fn create_report_stub(
    Json(payload): Json<CreateReportRequest>,
) -> Result<(StatusCode, Json<serde_json::Value>), AppError> {
    if payload.details.trim().chars().count() < 10 {
        return Err(AppError::BadRequest("توضیح مشکل باید حداقل ۱۰ نویسه باشد".into()));
    }
    Ok((
        StatusCode::ACCEPTED,
        Json(serde_json::json!({
            "ok": true,
            "targetType": payload.target_type,
            "targetId": payload.target_id,
            "reason": payload.reason,
            "contextRef": payload.context_ref
        })),
    ))
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    dotenvy::dotenv().ok();
    tracing_subscriber::fmt().with_env_filter("info").init();

    let db_url = std::env::var("DATABASE_URL").unwrap_or_else(|_| "sqlite://ael.db?mode=rwc".into());
    let pool = SqlitePoolOptions::new().max_connections(8).connect(&db_url).await?;
    let state = Arc::new(AppState { pool });

    let app = Router::new()
        .route("/healthz", get(healthz))
        .route("/readyz", get(readyz))
        .route("/api/v1/questions/search", get(search_questions))
        .route("/api/v1/reports", post(create_report_stub))
        .layer(CompressionLayer::new())
        .layer(TraceLayer::new_for_http())
        .layer(CorsLayer::permissive())
        .with_state(state);

    let port: u16 = std::env::var("PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(8080);
    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    tracing::info!("ael-api-rust listening on {addr}");
    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;
    Ok(())
}
