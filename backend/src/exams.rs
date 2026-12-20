use axum::{
    extract::{Path, State},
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

#[derive(Debug, Deserialize)]
pub struct CreateExamRequest {
    pub title: Option<String>,
    pub level_id: Option<String>,
    pub subject_id: Option<String>,
    pub exam_year: Option<i32>,
    pub limit: Option<i64>,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct ExamRow {
    pub id: Uuid,
    pub title: String,
    pub status: String,
    pub question_ids: Value,
    pub score_percent: Option<f64>,
    pub correct_count: Option<i32>,
    pub wrong_count: Option<i32>,
    pub blank_count: Option<i32>,
}

pub async fn create_exam(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<CreateExamRequest>,
) -> Result<Json<Value>, AppError> {
    let session = extract_session_from_headers(&headers, &state.config.session_secret)?;
    let limit = payload.limit.unwrap_or(20).clamp(1, 100);

    let qids: Vec<String> = sqlx::query_scalar(
        r#"
        SELECT id FROM questions
        WHERE visible_public = TRUE
          AND quarantined = FALSE
          AND ($1::text IS NULL OR level_id = $1)
          AND ($2::text IS NULL OR subject_id = $2)
          AND ($3::int IS NULL OR exam_year = $3)
        ORDER BY exam_year DESC NULLS LAST, question_number ASC NULLS LAST, id ASC
        LIMIT $4
        "#,
    )
    .bind(&payload.level_id)
    .bind(&payload.subject_id)
    .bind(payload.exam_year)
    .bind(limit)
    .fetch_all(&state.pool)
    .await?;

    if qids.is_empty() {
        return Err(AppError::NotFound("سؤال معتبری برای این فیلتر یافت نشد".into()));
    }

    let exam_id = Uuid::new_v4();
    let title = payload.title.unwrap_or_else(|| "آزمون تمرینی".to_string());
    let qids_json = serde_json::to_value(&qids).unwrap_or(json!([]));

    let exam = sqlx::query_as::<_, ExamRow>(
        r#"
        INSERT INTO exams (id, user_id, title, level_id, subject_id, exam_year, question_ids)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id, title, status, question_ids, score_percent, correct_count, wrong_count, blank_count
        "#,
    )
    .bind(exam_id)
    .bind(session.uid)
    .bind(title)
    .bind(payload.level_id)
    .bind(payload.subject_id)
    .bind(payload.exam_year)
    .bind(qids_json)
    .fetch_one(&state.pool)
    .await?;

    Ok(Json(json!({ "ok": true, "exam": exam })))
}

pub async fn get_exam(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(exam_id): Path<Uuid>,
) -> Result<Json<Value>, AppError> {
    let session = extract_session_from_headers(&headers, &state.config.session_secret)?;
    let exam = sqlx::query_as::<_, ExamRow>(
        r#"
        SELECT id, title, status, question_ids, score_percent, correct_count, wrong_count, blank_count
        FROM exams
        WHERE id = $1 AND user_id = $2
        "#,
    )
    .bind(exam_id)
    .bind(session.uid)
    .fetch_optional(&state.pool)
    .await?
    .ok_or_else(|| AppError::NotFound("آزمون یافت نشد".into()))?;

    Ok(Json(json!({ "ok": true, "exam": exam })))
}

#[derive(Debug, Deserialize)]
pub struct SubmitExamRequest {
    pub answers: std::collections::HashMap<String, Option<i32>>,
}

pub async fn submit_exam(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(exam_id): Path<Uuid>,
    Json(payload): Json<SubmitExamRequest>,
) -> Result<Json<Value>, AppError> {
    let session = extract_session_from_headers(&headers, &state.config.session_secret)?;
    let exam = sqlx::query_as::<_, ExamRow>(
        r#"
        SELECT id, title, status, question_ids, score_percent, correct_count, wrong_count, blank_count
        FROM exams
        WHERE id = $1 AND user_id = $2
        "#,
    )
    .bind(exam_id)
    .bind(session.uid)
    .fetch_optional(&state.pool)
    .await?
    .ok_or_else(|| AppError::NotFound("آزمون یافت نشد".into()))?;

    let qids: Vec<String> = serde_json::from_value(exam.question_ids).unwrap_or_default();
    let mut correct = 0i32;
    let mut wrong = 0i32;
    let mut blank = 0i32;

    let mut tx = state.pool.begin().await?;
    for qid in &qids {
        let selected = payload.answers.get(qid).copied().flatten();
        if selected.is_none() {
            blank += 1;
            continue;
        }
        let sel = selected.unwrap();
        if !(0..=3).contains(&sel) {
            wrong += 1;
            continue;
        }
        let row: Option<(Option<i32>, Value)> = sqlx::query_as(
            "SELECT correct_option, accepted_correct_options FROM questions WHERE id = $1",
        )
        .bind(qid)
        .fetch_optional(&mut *tx)
        .await?;

        let is_correct = if let Some((corr, acc_val)) = row {
            let acc: Vec<i32> = serde_json::from_value(acc_val).unwrap_or_default();
            if !acc.is_empty() { acc.contains(&sel) } else { corr == Some(sel) }
        } else {
            false
        };

        if is_correct { correct += 1; } else { wrong += 1; }

        sqlx::query(
            r#"
            INSERT INTO exam_answers (id, user_id, exam_id, question_id, selected_option, is_correct)
            VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT (exam_id, question_id) DO UPDATE SET
                selected_option = EXCLUDED.selected_option,
                is_correct = EXCLUDED.is_correct,
                answered_at = NOW()
            "#,
        )
        .bind(Uuid::new_v4())
        .bind(session.uid)
        .bind(exam_id)
        .bind(qid)
        .bind(sel)
        .bind(is_correct)
        .execute(&mut *tx)
        .await?;
    }

    let total = (correct + wrong + blank).max(1) as f64;
    // Standard Konkor negative marking: (3 * correct - wrong) / (3 * total) * 100
    let score_percent = (((3.0 * correct as f64) - wrong as f64) / (3.0 * total)) * 100.0;

    sqlx::query(
        r#"
        UPDATE exams
        SET status = 'submitted',
            score_percent = $2,
            correct_count = $3,
            wrong_count = $4,
            blank_count = $5,
            submitted_at = NOW()
        WHERE id = $1
        "#,
    )
    .bind(exam_id)
    .bind(score_percent)
    .bind(correct)
    .bind(wrong)
    .bind(blank)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;

    Ok(Json(json!({
        "ok": true,
        "examId": exam_id,
        "correct": correct,
        "wrong": wrong,
        "blank": blank,
        "scorePercent": (score_percent * 100.0).round() / 100.0
    })))
}
