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
    .0;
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
pub struct PracticeAttemptsRequest {
    #[serde(rename = "questionIds")]
    pub question_ids: Vec<String>,
}

#[derive(Debug, Deserialize)]
pub struct PracticeAnswerRequest {
    #[serde(rename = "attemptId")]
    pub attempt_id: Option<String>,
    #[serde(rename = "questionId")]
    pub question_id: String,
    #[serde(rename = "selectedOption")]
    pub selected_option: i32,
}

#[derive(Debug, sqlx::FromRow)]
struct QuestionKeyRow {
    correct_option: Option<i32>,
    accepted_correct_options: Value,
    explanation: String,
    trap_note: String,
    key_status: String,
    quarantined: bool,
}

struct ResolvedKey {
    correct_option: i32,
    accepted: Vec<i32>,
    explanation: String,
    trap_note: String,
    key_source: &'static str,
    in_db: bool,
}

/// Resolves the answer key for a question: unified Postgres first, then the
/// server-only client bank registry (concept checks and authored/mock banks
/// that are only shipped as public stems to the Mini App).
async fn resolve_practice_key(
    state: &AppState,
    question_id: &str,
) -> Result<ResolvedKey, AppError> {
    let row = sqlx::query_as::<_, QuestionKeyRow>(
        r#"
        SELECT correct_option, accepted_correct_options, explanation, trap_note, key_status, quarantined
        FROM questions
        WHERE id = $1
        "#,
    )
    .bind(question_id)
    .fetch_optional(&state.pool)
    .await?;

    let in_db = row.is_some();

    if let Some(row) = row {
        if row.quarantined {
            return Err(AppError::BadRequest(
                "این سؤال در حال بازبینی است و قابل تصحیح نیست".into(),
            ));
        }
        if let Some(correct) = row.correct_option {
            let stored: Vec<i32> =
                serde_json::from_value(row.accepted_correct_options).unwrap_or_default();
            let accepted = if stored.is_empty() {
                crate::practice_keys::accepted_options_for(question_id, correct)
            } else {
                stored
            };
            let key_source = if row.key_status.starts_with("official") {
                "official"
            } else {
                "derived"
            };
            // اگر توضیح یا دام در DB خالی بود، از رجیستری سرور تکمیل شود تا
            // سؤال‌های دارای کلید بدون توضیح نمانند (بدون تغییر کلید رسمی).
            let mut explanation = row.explanation;
            let mut trap_note = row.trap_note;
            if explanation.trim().is_empty() || trap_note.trim().is_empty() {
                if let Some(key) = state.client_keys.get(question_id) {
                    if explanation.trim().is_empty() {
                        explanation = key.explanation.clone();
                    }
                    if trap_note.trim().is_empty() {
                        trap_note = key.trap_note.clone();
                    }
                }
            }
            return Ok(ResolvedKey {
                correct_option: correct,
                accepted,
                explanation,
                trap_note,
                key_source,
                in_db,
            });
        }
    }

    if let Some(key) = state.client_keys.get(question_id) {
        return Ok(ResolvedKey {
            correct_option: key.correct_option,
            accepted: crate::practice_keys::accepted_options_for(question_id, key.correct_option),
            explanation: key.explanation.clone(),
            trap_note: key.trap_note.clone(),
            key_source: if key.bank == "examArchiveDerived" {
                "derived"
            } else {
                "official"
            },
            in_db,
        });
    }

    Err(AppError::NotFound("سؤال یافت نشد".into()))
}

fn build_reveal(
    question_id: &str,
    key: &ResolvedKey,
    was_correct: bool,
    replay: bool,
) -> Json<Value> {
    Json(json!({
        "questionId": question_id,
        "submitted": true,
        "wasCorrect": was_correct,
        "correctOption": key.correct_option,
        "acceptedCorrectOptions": key.accepted,
        "explanation": key.explanation,
        "trapNote": key.trap_note,
        "keySource": key.key_source,
        "replay": replay,
    }))
}

/// Issues one-time practice attempt tickets for the authenticated Mini App user.
pub async fn create_practice_attempts(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<PracticeAttemptsRequest>,
) -> Result<Json<Value>, AppError> {
    let session = extract_session_from_headers(&headers, &state.config.session_secret)?;
    let question_ids = payload.question_ids;
    if question_ids.is_empty() || question_ids.len() > 50 {
        return Err(AppError::BadRequest(
            "فهرست شناسهٔ سؤال نامعتبر است (۱ تا ۵۰ شناسهٔ یکتا)".into(),
        ));
    }
    let mut seen = std::collections::HashSet::with_capacity(question_ids.len());
    for id in &question_ids {
        if id.is_empty() || id.len() > 128 || !seen.insert(id.as_str()) {
            return Err(AppError::BadRequest(
                "فهرست شناسهٔ سؤال نامعتبر است (۱ تا ۵۰ شناسهٔ یکتا)".into(),
            ));
        }
    }
    for id in &question_ids {
        resolve_practice_key(&state, id).await.map_err(|err| match err {
            AppError::NotFound(_) => {
                AppError::NotFound("شناسهٔ سؤال در بانک سمت سرور یافت نشد".into())
            }
            other => other,
        })?;
    }

    let mut tx = state.pool.begin().await?;
    let mut attempts = Vec::with_capacity(question_ids.len());
    for question_id in &question_ids {
        let attempt_id = Uuid::new_v4();
        sqlx::query(
            "INSERT INTO practice_attempts (id, user_id, question_id) VALUES ($1, $2, $3)",
        )
        .bind(attempt_id)
        .bind(session.uid)
        .bind(question_id)
        .execute(&mut *tx)
        .await?;
        attempts.push(json!({ "attemptId": attempt_id, "questionId": question_id }));
    }
    tx.commit().await?;

    Ok(Json(json!({ "ok": true, "attempts": attempts })))
}

#[derive(Debug, sqlx::FromRow)]
struct PracticeAttemptRow {
    user_id: Uuid,
    question_id: String,
    consumed_at: Option<chrono::DateTime<chrono::Utc>>,
    selected_option: Option<i32>,
    is_correct: Option<bool>,
    expires_at: chrono::DateTime<chrono::Utc>,
}

fn invalid_attempt_error() -> AppError {
    AppError::Forbidden("بلیت این تلاش نامعتبر، مصرف‌شده یا منقضی است.".into())
}

/// Server-authoritative grading: consumes a practice attempt ticket exactly once
/// and reveals the key only for that question and that attempt (idempotent replay).
pub async fn submit_practice_answer(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<PracticeAnswerRequest>,
) -> Result<Json<Value>, AppError> {
    let session = extract_session_from_headers(&headers, &state.config.session_secret)?;

    if !(0..=3).contains(&payload.selected_option) {
        return Err(AppError::BadRequest("گزینه انتخاب‌شده باید بین ۰ تا ۳ باشد".into()));
    }

    let attempt_id = payload
        .attempt_id
        .as_deref()
        .and_then(|raw| Uuid::parse_str(raw.trim()).ok())
        .ok_or_else(|| AppError::BadRequest("بلیت این تلاش نامعتبر است.".into()))?;

    let key = resolve_practice_key(&state, &payload.question_id).await?;

    let attempt = sqlx::query_as::<_, PracticeAttemptRow>(
        r#"
        SELECT user_id, question_id, consumed_at, selected_option, is_correct, expires_at
        FROM practice_attempts
        WHERE id = $1
        "#,
    )
    .bind(attempt_id)
    .fetch_optional(&state.pool)
    .await?
    .ok_or_else(invalid_attempt_error)?;

    if attempt.user_id != session.uid {
        return Err(invalid_attempt_error());
    }
    if attempt.question_id != payload.question_id {
        return Err(AppError::BadRequest(
            "شناسهٔ تلاش قبلاً برای سؤال دیگری ثبت شده است".into(),
        ));
    }

    if attempt.consumed_at.is_some() {
        if attempt.selected_option != Some(payload.selected_option) {
            return Err(AppError::Conflict(
                "این تلاش قبلاً با گزینهٔ دیگری ثبت شده است.".into(),
            ));
        }
        let was_correct = attempt
            .is_correct
            .unwrap_or_else(|| key.accepted.contains(&payload.selected_option));
        return Ok(build_reveal(&payload.question_id, &key, was_correct, true));
    }
    if attempt.expires_at <= chrono::Utc::now() {
        return Err(invalid_attempt_error());
    }

    let was_correct = key.accepted.contains(&payload.selected_option);

    let mut tx = state.pool.begin().await?;
    let updated = sqlx::query(
        r#"
        UPDATE practice_attempts
        SET consumed_at = NOW(), selected_option = $1, is_correct = $2
        WHERE id = $3 AND user_id = $4 AND question_id = $5
          AND consumed_at IS NULL AND expires_at > NOW()
        "#,
    )
    .bind(payload.selected_option)
    .bind(was_correct)
    .bind(attempt_id)
    .bind(session.uid)
    .bind(&payload.question_id)
    .execute(&mut *tx)
    .await?;

    if updated.rows_affected() == 1 {
        if key.in_db {
            sqlx::query(
                r#"
                INSERT INTO exam_answers (id, user_id, question_id, selected_option, is_correct, idempotency_key)
                VALUES ($1, $2, $3, $4, $5, $6)
                ON CONFLICT DO NOTHING
                "#,
            )
            .bind(Uuid::new_v4())
            .bind(session.uid)
            .bind(&payload.question_id)
            .bind(payload.selected_option)
            .bind(was_correct)
            .bind(attempt_id.to_string())
            .execute(&mut *tx)
            .await?;
        }
        tx.commit().await?;
        return Ok(build_reveal(&payload.question_id, &key, was_correct, false));
    }
    tx.rollback().await.ok();

    // مسابقهٔ هم‌زمان: طرف دیگر همین تلاش را پیش از ما مصرف کرده است.
    let recorded = sqlx::query_as::<_, PracticeAttemptRow>(
        r#"
        SELECT user_id, question_id, consumed_at, selected_option, is_correct, expires_at
        FROM practice_attempts
        WHERE id = $1
        "#,
    )
    .bind(attempt_id)
    .fetch_optional(&state.pool)
    .await?;

    if let Some(row) = recorded {
        if row.user_id == session.uid
            && row.question_id == payload.question_id
            && row.consumed_at.is_some()
        {
            if row.selected_option != Some(payload.selected_option) {
                return Err(AppError::Conflict(
                    "این تلاش قبلاً با گزینهٔ دیگری ثبت شده است.".into(),
                ));
            }
            let recorded_correct = row.is_correct.unwrap_or(was_correct);
            return Ok(build_reveal(&payload.question_id, &key, recorded_correct, true));
        }
    }
    Err(AppError::Conflict(
        "این تلاش هم‌زمان مصرف شد؛ صف را تازه‌سازی کنید.".into(),
    ))
}
