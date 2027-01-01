use axum::{
    Json,
    extract::State,
    http::{HeaderMap, StatusCode},
};
use serde::Deserialize;
use serde_json::{Value, json};
use std::sync::Arc;
use uuid::Uuid;

use crate::{AppState, auth::extract_session_from_headers, common::AppError};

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
        return Err(AppError::BadRequest(
            "توضیح مشکل باید حداقل ۱۰ نویسه باشد".into(),
        ));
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

#[derive(Debug, Deserialize)]
pub struct CreateFeedbackRequest {
    pub category: Option<String>,
    pub body: Option<String>,
    #[serde(rename = "relatedEntityType")]
    pub related_entity_type: Option<String>,
    #[serde(rename = "relatedEntityId")]
    pub related_entity_id: Option<String>,
}

const FEEDBACK_CATEGORIES: &[&str] = &[
    "general",
    "question_report",
    "content_issue",
    "technical",
    "suggestion",
];

/// `POST /api/feedback` — Mini App «اعلام مشکل» and «پیام به ادمین».
/// Persists a feedback thread plus its first user message for the admin inbox.
pub async fn create_feedback(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<CreateFeedbackRequest>,
) -> Result<(StatusCode, Json<Value>), AppError> {
    let session = extract_session_from_headers(&headers, &state.config.session_secret)?;

    let text = payload
        .body
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
        .ok_or_else(|| AppError::BadRequest("متن پیام الزامی است".into()))?
        .to_string();
    let len = text.chars().count();
    if !(5..=4000).contains(&len) {
        return Err(AppError::BadRequest(
            "متن پیام باید بین ۵ تا ۴۰۰۰ نویسه باشد".into(),
        ));
    }

    let category = payload
        .category
        .as_deref()
        .map(str::trim)
        .filter(|c| FEEDBACK_CATEGORIES.contains(c))
        .unwrap_or("general");

    let related_entity_type = payload
        .related_entity_type
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
        .map(|v| v.chars().take(32).collect::<String>());
    let related_entity_id = payload
        .related_entity_id
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
        .map(|v| v.chars().take(160).collect::<String>());

    let thread_id = Uuid::new_v4();
    let mut tx = state.pool.begin().await?;

    sqlx::query(
        r#"
        INSERT INTO feedback_threads (
            id, user_id, telegram_user_id, chat_id, category, body,
            related_entity_type, related_entity_id
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        "#,
    )
    .bind(thread_id)
    .bind(session.uid)
    .bind(session.tgid)
    .bind(session.tgid)
    .bind(category)
    .bind(&text)
    .bind(related_entity_type)
    .bind(related_entity_id)
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO feedback_messages (id, thread_id, author_kind, author_id, body, is_internal_note)
        VALUES ($1, $2, 'user', $3, $4, FALSE)
        "#,
    )
    .bind(Uuid::new_v4())
    .bind(thread_id)
    .bind(session.uid.to_string())
    .bind(&text)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;

    Ok((
        StatusCode::CREATED,
        Json(json!({ "ok": true, "threadId": thread_id })),
    ))
}
