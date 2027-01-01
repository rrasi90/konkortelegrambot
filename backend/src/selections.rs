use axum::{
    Json,
    extract::{Path, State},
    http::HeaderMap,
};
use chrono::{DateTime, Utc};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::Row;
use std::sync::Arc;
use uuid::Uuid;

use crate::{AppState, auth::extract_session_from_headers, common::AppError};

#[derive(Debug, Clone)]
struct ExamSelectionRecord {
    exam_year: i32,
    sub_group_id: String,
    combination_code: Option<String>,
    set_code: Option<String>,
    exam_level: Option<String>,
    selected_at: DateTime<Utc>,
}

#[derive(Debug, Clone)]
struct CourseSelectionRecord {
    user_id: Uuid,
    exam_level: String,
    sub_group_id: String,
    course_id: String,
    is_active: bool,
    priority: i16,
    selected_at: DateTime<Utc>,
    deactivated_at: Option<DateTime<Utc>>,
}

fn normalize_profile_exam_level(value: &Value) -> Option<String> {
    let raw = value.as_str()?.to_lowercase();
    let cleaned: String = raw
        .chars()
        .filter(|c| !matches!(c, '\u{200c}' | '\u{200e}' | '\u{200f}' | '.'))
        .collect();
    let compact = cleaned.split_whitespace().collect::<Vec<_>>().join(" ");
    match compact.as_str() {
        "master" | "masters" | "arshad" | "ارشد" | "کارشناسی ارشد" => {
            Some("master".into())
        }
        "doctorate" | "phd" | "ph d" | "دکتری" | "دکترا" | "پی اچ دی" => {
            Some("doctorate".into())
        }
        "bachelor" | "bachelors" | "bsc" | "ba" | "کارشناسی" | "لیسانس" => {
            Some("bachelor".into())
        }
        _ => None,
    }
}

/// Doctorate degrees are selected by their official catalog major id instead
/// of a master's sub-group (they have different exam booklets).
fn normalize_selection_unit(raw: &str) -> String {
    match raw.trim() {
        "phd_all" => "phd_management_all".to_string(),
        other => other.to_string(),
    }
}

fn sub_group_allowed(group: &str) -> bool {
    matches!(
        group,
        "business"
            | "public"
            | "industrial"
            | "media"
            | "technology"
            | "foresight"
            | "stpolicy"
            | "financial"
            | "amad"
            | "phd_management_all"
            | "phd_business"
            | "phd_financial"
            | "phd_tourism_management"
    )
}

fn combination_codes(group: &str) -> &'static [&'static str] {
    match group {
        "business" => &["1"],
        "public" => &["2"],
        "industrial" => &["3"],
        "media" => &["5"],
        "technology" | "foresight" | "stpolicy" => &["6"],
        "financial" => &["7"],
        "amad" => &["4"],
        _ => &[],
    }
}

fn sub_group_tracks(group: &str) -> Vec<String> {
    let tracks: &[&str] = match group {
        "business" => &["common", "business", "strategy"],
        "industrial" => &["common", "industrial"],
        "technology" => &["common", "technology"],
        "phd_business" => &["common", "business", "strategy"],
        "phd_financial" => &["common", "financial"],
        "phd_tourism_management" => &["common", "tourism"],
        _ => &["common"],
    };
    tracks.iter().map(|t| (*t).to_string()).collect()
}

fn selection_to_json(selection: &ExamSelectionRecord) -> Value {
    json!({
        "examYear": selection.exam_year,
        "subGroupId": selection.sub_group_id.clone(),
        "combinationCode": selection.combination_code.clone(),
        "setCode": selection.set_code.clone(),
        "examLevel": selection.exam_level.clone(),
        "selectedAt": selection.selected_at.to_rfc3339(),
    })
}

fn candidate_scope_json(selection: Option<&ExamSelectionRecord>) -> Value {
    match selection {
        None => json!({
            "tracks": ["common"],
            "source": "study_tracks",
            "completeness": "mapped",
            "subGroupId": Value::Null,
        }),
        Some(sel) => {
            let tracks = sub_group_tracks(&sel.sub_group_id);
            let has_specialized = tracks.iter().any(|track| track != "common");
            json!({
                "tracks": tracks,
                "source": "exam_selection",
                "completeness": if has_specialized { "partial_mapping" } else { "shared_only_pending_mapping" },
                "subGroupId": sel.sub_group_id.clone(),
            })
        }
    }
}

fn course_to_json(row: &CourseSelectionRecord) -> Value {
    json!({
        "userId": row.user_id.to_string(),
        "examLevel": row.exam_level.clone(),
        "subGroupId": row.sub_group_id.clone(),
        "courseId": row.course_id.clone(),
        "isActive": row.is_active,
        "priority": row.priority as i64,
        "selectedAt": row.selected_at.to_rfc3339(),
        "deactivatedAt": row.deactivated_at.map(|d| d.to_rfc3339()),
    })
}

async fn load_active_selection(
    state: &Arc<AppState>,
    user_id: Uuid,
) -> Result<Option<ExamSelectionRecord>, AppError> {
    let row = sqlx::query(
        r#"
        SELECT exam_year, sub_group_id, combination_code, set_code, exam_level, selected_at
        FROM exam_selections
        WHERE user_id = $1 AND is_active = TRUE
        ORDER BY selected_at DESC
        LIMIT 1
        "#,
    )
    .bind(user_id)
    .fetch_optional(&state.pool)
    .await?;

    Ok(row.map(|r| ExamSelectionRecord {
        exam_year: r.get("exam_year"),
        sub_group_id: r.get("sub_group_id"),
        combination_code: r.get("combination_code"),
        set_code: r.get("set_code"),
        exam_level: r.get("exam_level"),
        selected_at: r.get("selected_at"),
    }))
}

async fn load_course_rows(
    state: &Arc<AppState>,
    user_id: Uuid,
) -> Result<Vec<CourseSelectionRecord>, AppError> {
    let rows = sqlx::query(
        r#"
        SELECT user_id, exam_level, sub_group_id, course_id, is_active, priority,
               selected_at, deactivated_at
        FROM learning_course_selections
        WHERE user_id = $1
        ORDER BY priority ASC, selected_at ASC
        "#,
    )
    .bind(user_id)
    .fetch_all(&state.pool)
    .await?;

    Ok(rows
        .into_iter()
        .map(|r| CourseSelectionRecord {
            user_id: r.get("user_id"),
            exam_level: r.get("exam_level"),
            sub_group_id: r.get("sub_group_id"),
            course_id: r.get("course_id"),
            is_active: r.get("is_active"),
            priority: r.get("priority"),
            selected_at: r.get("selected_at"),
            deactivated_at: r.get("deactivated_at"),
        })
        .collect())
}

async fn known_course_ids(state: &Arc<AppState>) -> Result<Vec<String>, AppError> {
    let rows = sqlx::query("SELECT id FROM subjects WHERE active = TRUE ORDER BY id")
        .fetch_all(&state.pool)
        .await?;
    Ok(rows.into_iter().map(|r| r.get::<String, _>("id")).collect())
}

fn scoped_courses(
    all: Vec<CourseSelectionRecord>,
    selection: Option<&ExamSelectionRecord>,
) -> Vec<CourseSelectionRecord> {
    if let Some(sel) = selection
        && let (Some(level), Some(group)) =
            (sel.exam_level.as_deref(), Some(sel.sub_group_id.as_str()))
    {
        return all
            .into_iter()
            .filter(|row| row.exam_level == level && row.sub_group_id == group)
            .collect();
    }
    all
}

fn parse_optional_code(value: Option<&Value>) -> Result<Option<String>, AppError> {
    match value {
        None | Some(Value::Null) => Ok(None),
        Some(Value::String(s)) => {
            let trimmed = s.trim();
            if trimmed.is_empty() {
                return Ok(None);
            }
            if trimmed.chars().count() > 16 {
                return Err(AppError::BadRequest("کد ترکیب/مجموعه نامعتبر است".into()));
            }
            Ok(Some(trimmed.to_string()))
        }
        Some(Value::Number(n)) => {
            let s = n.to_string();
            if s.chars().count() > 16 {
                return Err(AppError::BadRequest("کد ترکیب/مجموعه نامعتبر است".into()));
            }
            Ok(Some(s))
        }
        Some(_) => Err(AppError::BadRequest("کد ترکیب/مجموعه نامعتبر است".into())),
    }
}

/// `GET /api/exam-selection`
pub async fn get_exam_selection(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, AppError> {
    let session = extract_session_from_headers(&headers, &state.config.session_secret)?;
    let selection = load_active_selection(&state, session.uid).await?;
    Ok(Json(json!({
        "selection": selection.as_ref().map(selection_to_json),
        "candidateScope": candidate_scope_json(selection.as_ref()),
    })))
}

#[derive(Debug, Deserialize)]
pub struct SaveExamSelectionRequest {
    #[serde(rename = "examYear")]
    pub exam_year: Option<Value>,
    #[serde(rename = "subGroupId")]
    pub sub_group_id: Option<Value>,
    #[serde(rename = "combinationCode")]
    pub combination_code: Option<Value>,
    #[serde(rename = "setCode")]
    pub set_code: Option<Value>,
    #[serde(rename = "examLevel")]
    pub exam_level: Option<Value>,
}

/// `PUT /api/exam-selection`
pub async fn save_exam_selection(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<SaveExamSelectionRequest>,
) -> Result<Json<Value>, AppError> {
    let session = extract_session_from_headers(&headers, &state.config.session_secret)?;

    let exam_year = match payload.exam_year.as_ref() {
        Some(Value::Number(n)) => n.as_i64(),
        Some(Value::String(s)) => s.trim().parse::<i64>().ok(),
        _ => None,
    }
    .ok_or_else(|| AppError::BadRequest("سال کنکور نامعتبر است (1390–1420)".into()))?;
    if !(1390..=1420).contains(&exam_year) {
        return Err(AppError::BadRequest(
            "سال کنکور نامعتبر است (1390–1420)".into(),
        ));
    }

    let raw_sub_group_input = payload
        .sub_group_id
        .as_ref()
        .and_then(Value::as_str)
        .map(str::trim)
        .unwrap_or_default();
    if raw_sub_group_input.is_empty() || raw_sub_group_input.chars().count() > 64 {
        return Err(AppError::BadRequest("شناسه زیرگروه نامعتبر است".into()));
    }
    let raw_sub_group_owned = normalize_selection_unit(raw_sub_group_input);
    let raw_sub_group = raw_sub_group_owned.as_str();
    if !sub_group_allowed(raw_sub_group) {
        return Err(AppError::BadRequest(
            "زیرگروه انتخابی در کاتالوگ رسمی آزمون وجود ندارد".into(),
        ));
    }

    let combination_code = parse_optional_code(payload.combination_code.as_ref())?;
    let set_code = parse_optional_code(payload.set_code.as_ref())?;
    if let Some(code) = combination_code.as_deref()
        && !combination_codes(raw_sub_group).contains(&code)
    {
        return Err(AppError::BadRequest(
            "کد ترکیب انتخابی با زیرگروه رسمی سازگار نیست".into(),
        ));
    }

    let exam_level = match payload.exam_level.as_ref() {
        None | Some(Value::Null) => None,
        Some(v) if v.as_str().map(|s| s.trim().is_empty()).unwrap_or(false) => None,
        Some(v) => Some(normalize_profile_exam_level(v).ok_or_else(|| {
            AppError::BadRequest("سطح آزمون نامعتبر است؛ «کارشناسی»، «ارشد» یا «دکتری».".into())
        })?),
    };

    let mut tx = state.pool.begin().await?;
    sqlx::query(
        r#"
        INSERT INTO exam_selections (
            id, user_id, exam_year, sub_group_id, combination_code, set_code,
            exam_level, is_active, selected_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE, NOW())
        ON CONFLICT (user_id, exam_year) DO UPDATE SET
            sub_group_id = EXCLUDED.sub_group_id,
            combination_code = EXCLUDED.combination_code,
            set_code = EXCLUDED.set_code,
            exam_level = EXCLUDED.exam_level,
            is_active = TRUE,
            selected_at = NOW()
        "#,
    )
    .bind(Uuid::new_v4())
    .bind(session.uid)
    .bind(exam_year as i32)
    .bind(raw_sub_group)
    .bind(combination_code)
    .bind(set_code)
    .bind(exam_level)
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        "UPDATE exam_selections SET is_active = FALSE WHERE user_id = $1 AND exam_year <> $2 AND is_active = TRUE",
    )
    .bind(session.uid)
    .bind(exam_year as i32)
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;

    let selection = load_active_selection(&state, session.uid).await?;
    Ok(Json(json!({
        "ok": true,
        "selection": selection.as_ref().map(selection_to_json),
        "candidateScope": candidate_scope_json(selection.as_ref()),
    })))
}

/// `GET /api/course-selections`
pub async fn get_course_selections(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, AppError> {
    let session = extract_session_from_headers(&headers, &state.config.session_secret)?;
    let selection = load_active_selection(&state, session.uid).await?;
    let all = load_course_rows(&state, session.uid).await?;
    let scoped = scoped_courses(all, selection.as_ref());
    let known = known_course_ids(&state).await?;
    let active_ids: Vec<String> = scoped
        .iter()
        .filter(|row| row.is_active)
        .map(|row| row.course_id.clone())
        .collect();
    let unmapped: Vec<String> = active_ids
        .iter()
        .filter(|id| !known.contains(id))
        .cloned()
        .collect();
    let completeness = match selection.as_ref() {
        None => "unset",
        Some(sel) if sel.exam_level.is_none() || sel.sub_group_id.is_empty() => "unset",
        Some(_) if active_ids.is_empty() => "common_only",
        Some(_) if !unmapped.is_empty() => "partial_mapping",
        Some(_) => "complete",
    };
    let scope = json!({
        "level": selection.as_ref().and_then(|s| s.exam_level.clone()),
        "subGroupId": selection.as_ref().map(|s| s.sub_group_id.clone()),
        "examYear": selection.as_ref().map(|s| s.exam_year),
        "tracks": candidate_scope_json(selection.as_ref()).get("tracks").cloned().unwrap_or_else(|| json!(["common"])),
        "courses": active_ids,
        "completeness": completeness,
        "source": if selection.is_some() { "exam_selection" } else { "none" },
    });
    Ok(Json(json!({
        "selections": scoped.iter().map(course_to_json).collect::<Vec<_>>(),
        "active": active_ids,
        "catalog": {
            "knownCourseIds": known,
            "unmapped": unmapped,
            "status": if unmapped.is_empty() { "complete" } else { "partial" },
        },
        "scope": scope,
    })))
}

#[derive(Debug, Deserialize)]
pub struct SaveCourseSelectionsRequest {
    #[serde(rename = "courseIds")]
    pub course_ids: Option<Value>,
    #[serde(rename = "examLevel")]
    pub exam_level: Option<Value>,
    #[serde(rename = "subGroupId")]
    pub sub_group_id: Option<Value>,
}

fn valid_course_id(id: &str) -> bool {
    let len = id.len();
    (1..=64).contains(&len)
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

/// `PUT /api/course-selections`
pub async fn save_course_selections(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<SaveCourseSelectionsRequest>,
) -> Result<Json<Value>, AppError> {
    let session = extract_session_from_headers(&headers, &state.config.session_secret)?;

    let raw_courses = payload
        .course_ids
        .as_ref()
        .and_then(Value::as_array)
        .ok_or_else(|| AppError::BadRequest("فهرست درس‌ها لازم است".into()))?;
    if raw_courses.len() > 50 {
        return Err(AppError::BadRequest(
            "تعداد درس‌ها بیش از حد مجاز است".into(),
        ));
    }
    let mut course_ids: Vec<String> = Vec::new();
    for raw in raw_courses {
        let id = raw
            .as_str()
            .ok_or_else(|| AppError::BadRequest("شناسهٔ درس نامعتبر است".into()))?
            .trim();
        if !valid_course_id(id) {
            return Err(AppError::BadRequest(format!("شناسهٔ درس نامعتبر: {id}")));
        }
        if !course_ids.iter().any(|existing| existing == id) {
            course_ids.push(id.to_string());
        }
    }

    let current = load_active_selection(&state, session.uid).await?;
    let exam_level = payload
        .exam_level
        .as_ref()
        .and_then(normalize_profile_exam_level)
        .or_else(|| current.as_ref().and_then(|s| s.exam_level.clone()))
        .ok_or_else(|| AppError::Conflict("اول سطح آزمون را انتخاب کن".into()))?;

    let requested_sub_group = payload
        .sub_group_id
        .as_ref()
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);
    let sub_group_id = requested_sub_group
        .map(|raw| normalize_selection_unit(&raw))
        .or_else(|| current.as_ref().map(|s| s.sub_group_id.clone()))
        .ok_or_else(|| AppError::Conflict("اول زیرگروه آزمون را انتخاب کن".into()))?;
    if !sub_group_allowed(&sub_group_id) {
        return Err(AppError::BadRequest(
            "زیرگروه انتخاب‌شده در کاتالوگ آزمون وجود ندارد.".into(),
        ));
    }

    let mut tx = state.pool.begin().await?;
    let existing = sqlx::query(
        r#"
        SELECT course_id, is_active
        FROM learning_course_selections
        WHERE user_id = $1 AND exam_level = $2 AND sub_group_id = $3
        "#,
    )
    .bind(session.uid)
    .bind(&exam_level)
    .bind(&sub_group_id)
    .fetch_all(&mut *tx)
    .await?;

    if !course_ids.is_empty() {
        let ids: Vec<Uuid> = course_ids.iter().map(|_| Uuid::new_v4()).collect();
        let priorities: Vec<i16> = (0..course_ids.len() as i16).collect();
        sqlx::query(
            r#"
            INSERT INTO learning_course_selections (
                id, user_id, exam_level, sub_group_id, course_id,
                is_active, priority, selected_at, deactivated_at
            )
            SELECT t.id, $2, $3, $4, t.course_id, TRUE, t.priority, NOW(), NULL
            FROM unnest($1::uuid[], $5::text[], $6::smallint[]) AS t(id, course_id, priority)
            ON CONFLICT (user_id, exam_level, sub_group_id, course_id) DO UPDATE SET
                is_active = TRUE,
                priority = EXCLUDED.priority,
                deactivated_at = NULL,
                selected_at = CASE
                    WHEN learning_course_selections.is_active THEN learning_course_selections.selected_at
                    ELSE NOW()
                END
            "#,
        )
        .bind(ids.as_slice())
        .bind(session.uid)
        .bind(&exam_level)
        .bind(&sub_group_id)
        .bind(course_ids.as_slice())
        .bind(priorities.as_slice())
        .execute(&mut *tx)
        .await?;
    }

    let to_deactivate: Vec<String> = existing
        .iter()
        .filter(|row| {
            let id: String = row.get("course_id");
            let was_active: bool = row.get("is_active");
            was_active && !course_ids.iter().any(|keep| keep == &id)
        })
        .map(|row| row.get::<String, _>("course_id"))
        .collect();
    if !to_deactivate.is_empty() {
        sqlx::query(
            r#"
            UPDATE learning_course_selections
            SET is_active = FALSE, deactivated_at = NOW()
            WHERE user_id = $1 AND exam_level = $2 AND sub_group_id = $3
              AND course_id = ANY($4)
              AND is_active = TRUE
            "#,
        )
        .bind(session.uid)
        .bind(&exam_level)
        .bind(&sub_group_id)
        .bind(to_deactivate.as_slice())
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;

    let scoped: Vec<CourseSelectionRecord> = load_course_rows(&state, session.uid)
        .await?
        .into_iter()
        .filter(|row| row.exam_level == exam_level && row.sub_group_id == sub_group_id)
        .collect();
    let active: Vec<String> = scoped
        .iter()
        .filter(|row| row.is_active)
        .map(|row| row.course_id.clone())
        .collect();
    Ok(Json(json!({
        "ok": true,
        "selections": scoped.iter().map(course_to_json).collect::<Vec<_>>(),
        "active": active,
    })))
}

/// `GET /api/audio/episodes` — no hosted audio is published yet; return an honest empty list.
pub async fn list_audio_episodes(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, AppError> {
    let _session = extract_session_from_headers(&headers, &state.config.session_secret)?;
    Ok(Json(json!({ "episodes": [] })))
}

/// `GET /api/exam-simulation`
pub async fn list_exam_simulations(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, AppError> {
    let session = extract_session_from_headers(&headers, &state.config.session_secret)?;
    let rows = sqlx::query(
        r#"
        SELECT id, level, exam_year, sub_group_id, booklet_code, status,
               started_at, submitted_at, expires_at
        FROM exam_sessions
        WHERE user_id = $1
        ORDER BY created_at DESC
        LIMIT 20
        "#,
    )
    .bind(session.uid)
    .fetch_all(&state.pool)
    .await?;
    let now = Utc::now();
    let sessions: Vec<Value> = rows
        .into_iter()
        .map(|r| {
            let id: Uuid = r.get("id");
            let status: String = r.get("status");
            let expires_at: DateTime<Utc> = r.get("expires_at");
            let started_at: DateTime<Utc> = r.get("started_at");
            let submitted_at: Option<DateTime<Utc>> = r.get("submitted_at");
            json!({
                "id": id.to_string(),
                "level": r.get::<String, _>("level"),
                "examYear": r.get::<i32, _>("exam_year"),
                "subGroupId": r.get::<String, _>("sub_group_id"),
                "bookletCode": r.get::<String, _>("booklet_code"),
                "status": status,
                "startedAt": started_at.to_rfc3339(),
                "submittedAt": submitted_at.map(|d| d.to_rfc3339()),
                "expiresAt": expires_at.to_rfc3339(),
                "resumable": status == "active" && expires_at > now,
            })
        })
        .collect();
    Ok(Json(json!({ "sessions": sessions })))
}

/// `GET /api/exam-simulation/{id}`
pub async fn get_exam_simulation(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(raw_id): Path<String>,
) -> Result<Json<Value>, AppError> {
    let session = extract_session_from_headers(&headers, &state.config.session_secret)?;
    let session_id = Uuid::parse_str(&raw_id)
        .map_err(|_| AppError::NotFound("جلسهٔ شبیه‌سازی پیدا نشد.".into()))?;
    let row = sqlx::query(
        r#"
        SELECT id, level, exam_year, sub_group_id, booklet_code, status,
               started_at, submitted_at, expires_at, plan_snapshot, report
        FROM exam_sessions
        WHERE id = $1 AND user_id = $2
        "#,
    )
    .bind(session_id)
    .bind(session.uid)
    .fetch_optional(&state.pool)
    .await?
    .ok_or_else(|| AppError::NotFound("جلسهٔ شبیه‌سازی پیدا نشد.".into()))?;

    let responses = sqlx::query(
        r#"
        SELECT question_id, selected_option, is_correct
        FROM exam_session_responses
        WHERE session_id = $1
        "#,
    )
    .bind(session_id)
    .fetch_all(&state.pool)
    .await?;

    let plan: Value = row.get("plan_snapshot");
    Ok(Json(json!({
        "session": {
            "id": row.get::<Uuid, _>("id").to_string(),
            "level": row.get::<String, _>("level"),
            "examYear": row.get::<i32, _>("exam_year"),
            "subGroupId": row.get::<String, _>("sub_group_id"),
            "bookletCode": row.get::<String, _>("booklet_code"),
            "status": row.get::<String, _>("status"),
            "startedAt": row.get::<DateTime<Utc>, _>("started_at").to_rfc3339(),
            "expiresAt": row.get::<DateTime<Utc>, _>("expires_at").to_rfc3339(),
            "submittedAt": row.get::<Option<DateTime<Utc>>, _>("submitted_at").map(|d| d.to_rfc3339()),
            "combinationCode": plan.get("combinationCode").cloned().unwrap_or(Value::Null),
            "pathTitle": plan.get("pathTitle").cloned().unwrap_or(Value::Null),
        },
        "items": [],
        "report": row.get::<Option<Value>, _>("report"),
        "responses": responses.into_iter().map(|r| json!({
            "questionId": r.get::<String, _>("question_id"),
            "selectedOption": r.get::<i32, _>("selected_option"),
            "isCorrect": r.get::<bool, _>("is_correct"),
        })).collect::<Vec<_>>(),
    })))
}
