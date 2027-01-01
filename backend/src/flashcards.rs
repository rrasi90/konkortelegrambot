use axum::{
    Json,
    extract::{Path, Query, State},
    http::HeaderMap,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::sync::Arc;
use uuid::Uuid;

use crate::{
    AppState,
    auth::extract_session_from_headers,
    common::AppError,
    fsrs::{FsrsCardState, schedule_next},
};

#[derive(Debug, Deserialize)]
pub struct FlashcardsQuery {
    pub subject_id: Option<String>,
    pub due_only: Option<bool>,
    pub limit: Option<i64>,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct FlashcardRow {
    pub id: String,
    pub subject_id: Option<String>,
    pub course_id: String,
    pub chapter: String,
    pub topic: String,
    pub card_type: String,
    pub layer: String,
    pub difficulty: String,
    pub front: String,
    pub back: String,
}

/// Fail-closed: if `subject_id` is provided and doesn't match any real card, returns empty list.
pub async fn list_flashcards(
    State(state): State<Arc<AppState>>,
    Query(q): Query<FlashcardsQuery>,
) -> Result<Json<Value>, AppError> {
    let limit = q.limit.unwrap_or(50).clamp(1, 100);
    let _ = q.due_only;

    let cards = sqlx::query_as::<_, FlashcardRow>(
        r#"
        SELECT id, subject_id, course_id, chapter, topic, card_type, layer, difficulty, front, back
        FROM flashcards
        WHERE active = TRUE
          AND quarantined = FALSE
          AND ($1::text IS NULL OR subject_id = $1)
        ORDER BY id ASC
        LIMIT $2
        "#,
    )
    .bind(q.subject_id)
    .bind(limit)
    .fetch_all(&state.pool)
    .await?;

    Ok(Json(json!({ "ok": true, "flashcards": cards })))
}

#[derive(Debug, Deserialize)]
pub struct ReviewFlashcardRequest {
    pub rating: i32,
}

#[derive(Debug, sqlx::FromRow)]
struct ExistingFsrsRow {
    stability: f64,
    difficulty: f64,
    reps: i32,
    lapses: i32,
    state: String,
    correct_count: i32,
    wrong_count: i32,
    last_review_at: Option<DateTime<Utc>>,
}

pub async fn review_flashcard(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(flashcard_id): Path<String>,
    Json(payload): Json<ReviewFlashcardRequest>,
) -> Result<Json<Value>, AppError> {
    let session = extract_session_from_headers(&headers, &state.config.session_secret)?;
    if !(1..=4).contains(&payload.rating) {
        return Err(AppError::BadRequest(
            "امتیاز مرور باید بین ۱ تا ۴ باشد".into(),
        ));
    }

    let exists: Option<String> =
        sqlx::query_scalar("SELECT id FROM flashcards WHERE id = $1 AND active = TRUE")
            .bind(&flashcard_id)
            .fetch_optional(&state.pool)
            .await?;
    if exists.is_none() {
        return Err(AppError::NotFound("فلش‌کارت یافت نشد".into()));
    }

    let existing = sqlx::query_as::<_, ExistingFsrsRow>(
        r#"
        SELECT stability, difficulty, reps, lapses, state, correct_count, wrong_count, last_review_at
        FROM fsrs_state
        WHERE user_id = $1 AND flashcard_id = $2
        "#,
    )
    .bind(session.uid)
    .bind(&flashcard_id)
    .fetch_optional(&state.pool)
    .await?;

    let current = existing
        .map(|e| FsrsCardState {
            stability: e.stability,
            difficulty: e.difficulty,
            reps: e.reps,
            lapses: e.lapses,
            state: e.state,
            correct_count: e.correct_count,
            wrong_count: e.wrong_count,
            last_review_at: e.last_review_at,
        })
        .unwrap_or(FsrsCardState {
            stability: 0.0,
            difficulty: 5.0,
            reps: 0,
            lapses: 0,
            state: "new".into(),
            correct_count: 0,
            wrong_count: 0,
            last_review_at: None,
        });

    let now = Utc::now();
    let next = schedule_next(&current, payload.rating, now);

    let mut tx = state.pool.begin().await?;
    sqlx::query(
        r#"
        INSERT INTO fsrs_state (
            user_id, flashcard_id, stability, difficulty, reps, lapses, state,
            last_rating, last_review_at, next_review_at, correct_count, wrong_count, algorithm_version, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW())
        ON CONFLICT (user_id, flashcard_id) DO UPDATE SET
            stability = EXCLUDED.stability,
            difficulty = EXCLUDED.difficulty,
            reps = EXCLUDED.reps,
            lapses = EXCLUDED.lapses,
            state = EXCLUDED.state,
            last_rating = EXCLUDED.last_rating,
            last_review_at = EXCLUDED.last_review_at,
            next_review_at = EXCLUDED.next_review_at,
            correct_count = EXCLUDED.correct_count,
            wrong_count = EXCLUDED.wrong_count,
            algorithm_version = EXCLUDED.algorithm_version,
            updated_at = NOW()
        "#,
    )
    .bind(session.uid)
    .bind(&flashcard_id)
    .bind(next.stability)
    .bind(next.difficulty)
    .bind(next.reps)
    .bind(next.lapses)
    .bind(&next.state)
    .bind(payload.rating)
    .bind(now)
    .bind(next.next_review_at)
    .bind(next.correct_count)
    .bind(next.wrong_count)
    .bind(next.algorithm_version)
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO flashcard_reviews (id, user_id, flashcard_id, rating, elapsed_days, scheduled_days, reviewed_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        "#,
    )
    .bind(Uuid::new_v4())
    .bind(session.uid)
    .bind(&flashcard_id)
    .bind(payload.rating)
    .bind(next.elapsed_days)
    .bind(next.scheduled_days)
    .bind(now)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;

    Ok(Json(
        json!({ "ok": true, "flashcardId": flashcard_id, "fsrs": next }),
    ))
}
