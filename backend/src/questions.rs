use axum::{
    Json,
    extract::{Path, Query, State},
    http::HeaderMap,
    response::Response,
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::sync::Arc;
use uuid::Uuid;

use crate::{AppState, auth::extract_session_from_headers, common::AppError};

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct SubjectRow {
    pub id: String,
    pub title_fa: String,
    pub short_title_fa: String,
    pub hue: String,
}

/// Cached near-static catalogue payload: one query instead of N+1 round trips.
pub async fn list_subjects(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    if let Some(response) = state.cache.cached("subjects", &headers) {
        return Ok(response);
    }
    let subjects = sqlx::query_as::<_, SubjectRow>(
        "SELECT id, title_fa, short_title_fa, hue FROM subjects WHERE active = TRUE ORDER BY id",
    )
    .fetch_all(&state.pool)
    .await?;
    Ok(state.cache.store(
        "subjects",
        &headers,
        &json!({ "ok": true, "subjects": subjects }),
    ))
}

#[derive(Debug, sqlx::FromRow)]
struct MajorAggregateRow {
    id: String,
    level_id: String,
    family: String,
    title_fa: String,
    hint_fa: String,
    exam_code: Option<String>,
    subject_ids: Vec<String>,
}

impl MajorAggregateRow {
    fn into_json(self) -> Value {
        json!({
            "id": self.id,
            "level_id": self.level_id,
            "family": self.family,
            "title_fa": self.title_fa,
            "hint_fa": self.hint_fa,
            "exam_code": self.exam_code,
            "subject_ids": self.subject_ids,
        })
    }
}

const KNOWN_MAJOR_LEVELS: [&str; 3] = ["bachelor", "master", "doctorate"];

/// Single aggregate query (majors + grouped subject ids) instead of one query
/// per major.
async fn fetch_majors(state: &AppState, level_id: Option<&str>) -> Result<Vec<Value>, AppError> {
    let rows = sqlx::query_as::<_, MajorAggregateRow>(
        r#"
        SELECT m.id, m.level_id, m.family, m.title_fa, m.hint_fa, m.exam_code,
               COALESCE(
                   array_agg(ms.subject_id ORDER BY ms.sort_order, ms.subject_id)
                       FILTER (WHERE ms.subject_id IS NOT NULL),
                   ARRAY[]::text[]
               ) AS subject_ids
        FROM majors m
        LEFT JOIN major_subjects ms ON ms.major_id = m.id
        WHERE m.active = TRUE
          AND ($1::text IS NULL OR m.level_id = $1)
        GROUP BY m.id, m.level_id, m.family, m.title_fa, m.hint_fa, m.exam_code
        ORDER BY m.level_id, m.title_fa, m.id
        "#,
    )
    .bind(level_id)
    .fetch_all(&state.pool)
    .await?;
    Ok(rows.into_iter().map(MajorAggregateRow::into_json).collect())
}

#[derive(Debug, Deserialize)]
pub struct ListMajorsQuery {
    pub level_id: Option<String>,
}

/// رشته‌های فعال را با درس‌هایشان برمی‌گرداند؛ منبع سرور برای انتخاب رشته در مینی‌اپ.
pub async fn list_majors(
    State(state): State<Arc<AppState>>,
    Query(q): Query<ListMajorsQuery>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    let level_id = q
        .level_id
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    let cache_key = match level_id.as_deref() {
        None => Some("majors:all".to_string()),
        Some(level) if KNOWN_MAJOR_LEVELS.contains(&level) => Some(format!("majors:{level}")),
        Some(_) => None,
    };

    if let Some(key) = cache_key.as_deref()
        && let Some(response) = state.cache.cached(key, &headers)
    {
        return Ok(response);
    }

    let majors = fetch_majors(&state, level_id.as_deref()).await?;
    let payload = json!({ "ok": true, "majors": majors });
    match cache_key.as_deref() {
        Some(key) => Ok(state.cache.store(key, &headers, &payload)),
        None => Ok(crate::cache::uncached_json_response(&payload, &headers)),
    }
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct LevelRow {
    pub id: String,
    pub title_fa: String,
    pub sort_order: i32,
}

#[derive(Debug, sqlx::FromRow)]
struct CatalogSubjectRow {
    id: String,
    title_fa: String,
    short_title_fa: String,
    hue: String,
    question_count: i64,
}

async fn fetch_levels(state: &AppState) -> Result<Vec<LevelRow>, AppError> {
    Ok(sqlx::query_as::<_, LevelRow>(
        "SELECT id, title_fa, sort_order FROM exam_levels WHERE active = TRUE ORDER BY sort_order, id",
    )
    .fetch_all(&state.pool)
    .await?)
}

async fn fetch_catalog_subjects(state: &AppState) -> Result<Vec<Value>, AppError> {
    let rows = sqlx::query_as::<_, CatalogSubjectRow>(
        r#"
        SELECT s.id, s.title_fa, s.short_title_fa, s.hue,
               (SELECT COUNT(*)
                FROM questions q
                WHERE q.subject_id = s.id
                  AND q.visible_public = TRUE
                  AND q.quarantined = FALSE) AS question_count
        FROM subjects s
        WHERE s.active = TRUE
        ORDER BY s.id
        "#,
    )
    .fetch_all(&state.pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(|row| {
            json!({
                "id": row.id,
                "title_fa": row.title_fa,
                "short_title_fa": row.short_title_fa,
                "hue": row.hue,
                "question_count": row.question_count,
            })
        })
        .collect())
}

/// کاتالوگ کامل (سطوح، درس‌ها، رشته‌ها و نگاشت) به‌همراه تعداد سؤال عمومی هر درس،
/// تا مینی‌اپ بتواند درس‌های بدون بانک سؤال را صادقانه از درس‌های پوشش‌دار جدا کند.
pub async fn list_catalog(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    if let Some(response) = state.cache.cached("catalog", &headers) {
        return Ok(response);
    }

    let (levels, subjects, majors) = tokio::try_join!(
        fetch_levels(&state),
        fetch_catalog_subjects(&state),
        fetch_majors(&state, None),
    )?;

    Ok(state.cache.store(
        "catalog",
        &headers,
        &json!({
            "ok": true,
            "levels": levels,
            "subjects": subjects,
            "majors": majors,
        }),
    ))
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

    Ok(Json(
        json!({ "ok": true, "questions": rows, "limit": limit, "offset": offset }),
    ))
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
    id: String,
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
fn resolve_key_from_row(
    state: &AppState,
    question_id: &str,
    row: Option<QuestionKeyRow>,
) -> Result<ResolvedKey, AppError> {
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
            if (explanation.trim().is_empty() || trap_note.trim().is_empty())
                && let Some(key) = state.client_keys.get(question_id)
            {
                if explanation.trim().is_empty() {
                    explanation = key.explanation;
                }
                if trap_note.trim().is_empty() {
                    trap_note = key.trap_note;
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
            explanation: key.explanation,
            trap_note: key.trap_note,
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

async fn resolve_practice_key(
    state: &AppState,
    question_id: &str,
) -> Result<ResolvedKey, AppError> {
    let row = sqlx::query_as::<_, QuestionKeyRow>(
        r#"
        SELECT id, correct_option, accepted_correct_options, explanation, trap_note, key_status, quarantined
        FROM questions
        WHERE id = $1
        "#,
    )
    .bind(question_id)
    .fetch_optional(&state.pool)
    .await?;
    resolve_key_from_row(state, question_id, row)
}

/// Batch variant used when issuing many attempt tickets: one query for all
/// question keys instead of one round trip per question.
async fn resolve_practice_keys_batch(
    state: &AppState,
    question_ids: &[String],
) -> Result<Vec<ResolvedKey>, AppError> {
    let rows = sqlx::query_as::<_, QuestionKeyRow>(
        r#"
        SELECT id, correct_option, accepted_correct_options, explanation, trap_note, key_status, quarantined
        FROM questions
        WHERE id = ANY($1)
        "#,
    )
    .bind(question_ids)
    .fetch_all(&state.pool)
    .await?;

    let mut by_id: std::collections::HashMap<String, QuestionKeyRow> =
        std::collections::HashMap::with_capacity(rows.len());
    for row in rows {
        by_id.insert(row.id.clone(), row);
    }

    let mut keys = Vec::with_capacity(question_ids.len());
    for question_id in question_ids {
        let row = by_id.remove(question_id);
        keys.push(resolve_key_from_row(state, question_id, row)?);
    }
    Ok(keys)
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
    resolve_practice_keys_batch(&state, &question_ids)
        .await
        .map_err(|err| match err {
            AppError::NotFound(_) => {
                AppError::NotFound("شناسهٔ سؤال در بانک سمت سرور یافت نشد".into())
            }
            other => other,
        })?;

    let attempt_ids: Vec<Uuid> = question_ids.iter().map(|_| Uuid::new_v4()).collect();
    sqlx::query(
        r#"
        INSERT INTO practice_attempts (id, user_id, question_id)
        SELECT t.id, $2, t.question_id
        FROM unnest($1::uuid[], $3::text[]) AS t(id, question_id)
        "#,
    )
    .bind(attempt_ids.as_slice())
    .bind(session.uid)
    .bind(question_ids.as_slice())
    .execute(&state.pool)
    .await?;

    let attempts: Vec<Value> = attempt_ids
        .iter()
        .zip(question_ids.iter())
        .map(|(attempt_id, question_id)| {
            json!({ "attemptId": attempt_id, "questionId": question_id })
        })
        .collect();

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
        return Err(AppError::BadRequest(
            "گزینه انتخاب‌شده باید بین ۰ تا ۳ باشد".into(),
        ));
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

    if let Some(row) = recorded
        && row.user_id == session.uid
        && row.question_id == payload.question_id
        && row.consumed_at.is_some()
    {
        if row.selected_option != Some(payload.selected_option) {
            return Err(AppError::Conflict(
                "این تلاش قبلاً با گزینهٔ دیگری ثبت شده است.".into(),
            ));
        }
        let recorded_correct = row.is_correct.unwrap_or(was_correct);
        return Ok(build_reveal(
            &payload.question_id,
            &key,
            recorded_correct,
            true,
        ));
    }
    Err(AppError::Conflict(
        "این تلاش هم‌زمان مصرف شد؛ صف را تازه‌سازی کنید.".into(),
    ))
}
