use axum::{
    extract::{Path, Query, State},
    http::HeaderMap,
    Json,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::Arc;
use uuid::Uuid;

use crate::{
    auth::extract_session_from_headers,
    common::AppError,
    AppState,
};

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct SubjectRow {
    pub id: String,
    pub title_fa: String,
    pub short_title_fa: String,
    pub hue: String,
}

pub async fn list_subjects(State(state): State<Arc<AppState>>) -> Result<Json<Value>, AppError> {
    let subjects = sqlx::query_as::<_, SubjectRow>(
        "SELECT id, title_fa, short_title_fa, hue FROM subjects WHERE active = TRUE ORDER BY id",
    )
    .fetch_all(&state.pool)
    .await?;
    Ok(Json(json!({ "ok": true, "subjects": subjects })))
}

#[derive(Debug, Deserialize)]
pub struct ListQuestionsQuery {
    pub level_id: Option<String>,
    pub subject_id: Option<String>,
    pub exam_year: Option<i32>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct PublicQuestionRow {
    pub id: String,
    pub level_id: Option<String>,
    pub subject_id: Option<String>,
    pub exam_year: Option<i32>,
    pub question_number: Option<i32>,
    pub stem: String,
    pub options_json: Value,
}

/// Never returns correct_option or explanation before the user answers.
pub async fn list_questions(
    State(state): State<Arc<AppState>>,
    Query(q): Query<ListQuestionsQuery>,
) -> Result<Json<Value>, AppError> {
    let limit = q.limit.unwrap_or(20).clamp(1, 50);
    let offset = q.offset.unwrap_or(0).max(0);

    let rows = sqlx::query_as::<_, PublicQuestionRow>(
        r#"
        SELECT id, level_id, subject_id, exam_year, question_number, stem, options_json
        FROM questions
        WHERE visible_public = TRUE
          AND quarantined = FALSE
          AND ($1::text IS NULL OR level_id = $1)
          AND ($2::text IS NULL OR subject_id = $2)
          AND ($3::int IS NULL OR exam_year = $3)
        ORDER BY exam_year DESC NULLS LAST, question_number ASC NULLS LAST, id ASC
        LIMIT $4 OFFSET $5
        "#,
    )
    .bind(q.level_id)
    .bind(q.subject_id)
    .bind(q.exam_year)
    .bind(limit)
    .bind(offset)
    .fetch_all(&state.pool)
    .await?;

    Ok(Json(json!({ "ok": true, "questions": rows, "limit": limit, "offset": offset })))
}

pub async fn get_question(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
) -> Result<Json<Value>, AppError> {
    let row = sqlx::query_as::<_, PublicQuestionRow>(
        r#"
        SELECT id, level_id, subject_id, exam_year, question_number, stem, options_json
        FROM questions
        WHERE id = $1 AND visible_public = TRUE AND quarantined = FALSE
        "#,
    )
    .bind(id)
    .fetch_optional(&state.pool)
    .await?
    .ok_or_else(|| AppError::NotFound("سؤال یافت نشد".into()))?;

    Ok(Json(json!({ "ok": true, "question": row })))
}

#[derive(Debug, Deserialize)]
pub struct PracticeAnswerRequest {
    #[serde(rename = "questionId")]
    pub question_id: String,
    #[serde(rename = "selectedOption")]
    pub selected_option: i32,
    #[serde(rename = "idempotencyKey")]
    pub idempotency_key: Option<String>,
}

#[derive(Debug, sqlx::FromRow)]
struct QuestionKeyRow {
    correct_option: Option<i32>,
    accepted_correct_options: Value,
    explanation: String,
    trap_note: String,
    source_text: String,
    verified: bool,
    quarantined: bool,
}

/// Server-authoritative grading endpoint reading directly from the unified Postgres source.
pub async fn submit_practice_answer(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<PracticeAnswerRequest>,
) -> Result<Json<Value>, AppError> {
    let session = extract_session_from_headers(&headers, &state.config.session_secret).ok();

    if !(1..=4).contains(&payload.selected_option) {
        return Err(AppError::BadRequest("گزینه انتخاب‌شده باید بین ۱ تا ۴ باشد".into()));
    }

    let key = sqlx::query_as::<_, QuestionKeyRow>(
        r#"
        SELECT correct_option, accepted_correct_options, explanation, trap_note, source_text, verified, quarantined
        FROM questions
        WHERE id = $1
        "#,
    )
    .bind(&payload.question_id)
    .fetch_optional(&state.pool)
    .await?
    .ok_or_else(|| AppError::NotFound("سؤال یافت نشد".into()))?;

    if key.quarantined {
        return Err(AppError::BadRequest("این سؤال در حال بازبینی است و قابل تصحیح نیست".into()));
    }

    let accepted: Vec<i32> = serde_json::from_value(key.accepted_correct_options).unwrap_or_default();
    let correct_opt = key.correct_option;
    let is_correct = if !accepted.is_empty() {
        accepted.contains(&payload.selected_option)
    } else {
        correct_opt == Some(payload.selected_option)
    };

    // Persist attempt if authenticated.
    if let Some(sess) = session {
        sqlx::query(
            r#"
            INSERT INTO exam_answers (id, user_id, question_id, selected_option, is_correct, idempotency_key)
            VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT DO NOTHING
            "#,
        )
        .bind(Uuid::new_v4())
        .bind(sess.uid)
        .bind(&payload.question_id)
        .bind(payload.selected_option)
        .bind(is_correct)
        .bind(payload.idempotency_key)
        .execute(&state.pool)
        .await?;
    }

    Ok(Json(json!({
        "ok": true,
        "questionId": payload.question_id,
        "selectedOption": payload.selected_option,
        "isCorrect": is_correct,
        "correctOption": correct_opt,
        "acceptedCorrectOptions": accepted,
        "explanation": key.explanation,
        "trapNote": key.trap_note,
        "source": key.source_text,
        "verified": key.verified
    })))
}
