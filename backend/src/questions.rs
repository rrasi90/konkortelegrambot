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

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct MajorRow {
    pub id: String,
    pub level_id: String,
    pub family: String,
    pub title_fa: String,
    pub hint_fa: String,
    pub exam_code: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ListMajorsQuery {
    pub level_id: Option<String>,
}

/// رشته‌های فعال را با درس‌هایشان برمی‌گرداند؛ منبع سرور برای انتخاب رشته در مینی‌اپ.
pub async fn list_majors(
    State(state): State<Arc<AppState>>,
    Query(q): Query<ListMajorsQuery>,
) -> Result<Json<Value>, AppError> {
    let rows = sqlx::query_as::<_, MajorRow>(
        r#"
        SELECT id, level_id, family, title_fa, hint_fa, exam_code
        FROM majors
        WHERE active = TRUE
          AND ($1::text IS NULL OR level_id = $1)
        ORDER BY level_id, title_fa, id
        "#,
    )
    .bind(q.level_id)
    .fetch_all(&state.pool)
    .await?;

    let mut majors = Vec::with_capacity(rows.len());
    for row in rows {
        let subject_rows = sqlx::query_scalar::<_, String>(
            "SELECT subject_id FROM major_subjects WHERE major_id = $1 ORDER BY sort_order, subject_id",
        )
        .bind(&row.id)
        .fetch_all(&state.pool)
        .await?;
        majors.push(json!({
            "id": row.id,
            "level_id": row.level_id,
            "levelId": row.level_id,
            "family": row.family,
            "title_fa": row.title_fa,
            "titleFa": row.title_fa,
            "hint_fa": row.hint_fa,
            "hintFa": row.hint_fa,
            "exam_code": row.exam_code,
            "examCode": row.exam_code,
            "subject_ids": subject_rows,
            "subjectIds": subject_rows,
        }));
    }

    Ok(Json(json!({ "ok": true, "majors": majors })))
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct LevelRow {
    pub id: String,
    pub title_fa: String,
    pub sort_order: i32,
}

/// کاتالوگ کامل (سطوح، درس‌ها، رشته‌ها و نگاشت) به‌همراه تعداد سؤال عمومی هر درس،
/// تا مینی‌اپ بتواند درس‌های بدون بانک سؤال را صادقانه از درس‌های پوشش‌دار جدا کند.
pub async fn list_catalog(
    State(state): State<Arc<AppState>>,
) -> Result<Json<Value>, AppError> {
    let levels = sqlx::query_as::<_, LevelRow>(
        "SELECT id, title_fa, sort_order FROM exam_levels WHERE active = TRUE ORDER BY sort_order, id",
    )
    .fetch_all(&state.pool)
    .await?;

    let subject_rows = sqlx::query_as::<_, SubjectRow>(
        "SELECT id, title_fa, short_title_fa, hue FROM subjects WHERE active = TRUE ORDER BY id",
    )
    .fetch_all(&state.pool)
    .await?;

    let mut subjects = Vec::with_capacity(subject_rows.len());
    for row in subject_rows {
        let question_count: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM questions WHERE subject_id = $1 AND visible_public = TRUE AND quarantined = FALSE",
        )
        .bind(&row.id)
        .fetch_one(&state.pool)
        .await?;
        subjects.push(json!({
            "id": row.id,
            "title_fa": row.title_fa,
            "titleFa": row.title_fa,
            "short_title_fa": row.short_title_fa,
            "shortTitleFa": row.short_title_fa,
            "hue": row.hue,
            "question_count": question_count,
            "questionCount": question_count,
        }));
    }

    let majors_value = list_majors(
        State(state.clone()),
        Query(ListMajorsQuery { level_id: None }),
    )
    .await?
    .into_inner();
    let majors = majors_value.get("majors").cloned().unwrap_or_else(|| json!([]));

    Ok(Json(json!({
        "ok": true,
        "levels": levels,
        "subjects": subjects,
        "majors": majors,
    })))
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

    if !(0..=3).contains(&payload.selected_option) {
        return Err(AppError::BadRequest("گزینه انتخاب‌شده باید بین ۰ تا ۳ باشد".into()));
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
