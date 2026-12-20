use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::Arc;
use uuid::Uuid;

use crate::{
    auth::extract_session_from_headers,
    common::AppError,
    AppState,
};

#[derive(Debug, Deserialize)]
pub struct CreateReportRequest {
    pub target_type: String,
    pub target_id: String,
    pub reason: String,
    pub details: String,
    pub context_ref: Option<String>,
}

pub async fn create_report(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<CreateReportRequest>,
) -> Result<(StatusCode, Json<Value>), AppError> {
    if payload.details.trim().chars().count() < 10 {
        return Err(AppError::BadRequest("توضیح مشکل باید حداقل ۱۰ نویسه باشد".into()));
    }
    let user_id = extract_session_from_headers(&headers, &state.config.session_secret)
        .ok()
        .map(|s| s.uid);

    let id = Uuid::new_v4();
    sqlx::query(
        r#"
        INSERT INTO content_reports (id, user_id, target_type, target_id, reason, details, context_ref)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        "#,
    )
    .bind(id)
    .bind(user_id)
    .bind(payload.target_type)
    .bind(payload.target_id)
    .bind(payload.reason)
    .bind(payload.details)
    .bind(payload.context_ref)
    .execute(&state.pool)
    .await?;

    Ok((StatusCode::CREATED, Json(json!({ "ok": true, "id": id }))))
}
