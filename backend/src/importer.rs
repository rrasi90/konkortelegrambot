//! Idempotent catalog and question-bank importer shared by the server bootstrap
//! and the standalone `import_content` binary.
//!
//! Safety rules:
//! - Preserve canonical source IDs.
//! - Never invent or alter official keys; store the 0-based `correctOption` as-is.
//! - Skip corrupt explanations containing `????`.
//! - Never mark content `verified` unless the source explicitly says so.
//! - Quarantine unresolved/no-answer questions from public access.

use serde_json::{Value, json};
use sqlx::PgPool;
use std::{collections::HashMap, error::Error, fs, path::Path};

const UPSERT_BATCH_SIZE: usize = 250;

async fn upsert_questions_batch(pool: &PgPool, batch: &mut Vec<Value>) -> ImportResult<()> {
    if batch.is_empty() {
        return Ok(());
    }
    let payload = Value::Array(std::mem::take(batch));
    sqlx::query(
        r#"
        INSERT INTO questions (
            id, level_id, subject_id, exam_year, exam_code, question_number,
            stem, options_json, correct_option, accepted_correct_options,
            explanation, trap_note, source_text, key_status, verified,
            quarantined, visible_public, content_version
        )
        SELECT
            t.id,
            (SELECT id FROM exam_levels WHERE id = t.level_id),
            (SELECT id FROM subjects WHERE id = t.subject_id),
            t.exam_year, t.exam_code, t.question_number,
            t.stem, t.options_json, t.correct_option, t.accepted_correct_options,
            t.explanation, t.trap_note, t.source_text, t.key_status, t.verified,
            t.quarantined, t.visible_public, t.content_version
        FROM jsonb_to_recordset($1::jsonb) AS t(
            id text,
            level_id text,
            subject_id text,
            exam_year integer,
            exam_code text,
            question_number integer,
            stem text,
            options_json jsonb,
            correct_option integer,
            accepted_correct_options jsonb,
            explanation text,
            trap_note text,
            source_text text,
            key_status text,
            verified boolean,
            quarantined boolean,
            visible_public boolean,
            content_version text
        )
        ON CONFLICT (id) DO UPDATE SET
            level_id = EXCLUDED.level_id,
            subject_id = EXCLUDED.subject_id,
            exam_year = EXCLUDED.exam_year,
            exam_code = EXCLUDED.exam_code,
            question_number = EXCLUDED.question_number,
            stem = EXCLUDED.stem,
            options_json = EXCLUDED.options_json,
            correct_option = COALESCE(EXCLUDED.correct_option, questions.correct_option),
            accepted_correct_options = CASE
                WHEN jsonb_array_length(EXCLUDED.accepted_correct_options) > 0
                THEN EXCLUDED.accepted_correct_options
                ELSE questions.accepted_correct_options
            END,
            explanation = CASE WHEN EXCLUDED.explanation <> '' THEN EXCLUDED.explanation ELSE questions.explanation END,
            trap_note = CASE WHEN EXCLUDED.trap_note <> '' THEN EXCLUDED.trap_note ELSE questions.trap_note END,
            source_text = CASE WHEN EXCLUDED.source_text <> '' THEN EXCLUDED.source_text ELSE questions.source_text END,
            key_status = EXCLUDED.key_status,
            verified = EXCLUDED.verified,
            quarantined = EXCLUDED.quarantined,
            visible_public = EXCLUDED.visible_public,
            content_version = EXCLUDED.content_version,
            updated_at = NOW()
        WHERE
            questions.level_id IS DISTINCT FROM EXCLUDED.level_id
            OR questions.subject_id IS DISTINCT FROM EXCLUDED.subject_id
            OR questions.exam_year IS DISTINCT FROM EXCLUDED.exam_year
            OR questions.exam_code IS DISTINCT FROM EXCLUDED.exam_code
            OR questions.question_number IS DISTINCT FROM EXCLUDED.question_number
            OR questions.stem IS DISTINCT FROM EXCLUDED.stem
            OR questions.options_json IS DISTINCT FROM EXCLUDED.options_json
            OR questions.correct_option IS DISTINCT FROM COALESCE(EXCLUDED.correct_option, questions.correct_option)
            OR (jsonb_array_length(EXCLUDED.accepted_correct_options) > 0
                AND questions.accepted_correct_options IS DISTINCT FROM EXCLUDED.accepted_correct_options)
            OR (EXCLUDED.explanation <> ''
                AND questions.explanation IS DISTINCT FROM EXCLUDED.explanation)
            OR (EXCLUDED.trap_note <> ''
                AND questions.trap_note IS DISTINCT FROM EXCLUDED.trap_note)
            OR (EXCLUDED.source_text <> ''
                AND questions.source_text IS DISTINCT FROM EXCLUDED.source_text)
            OR questions.key_status IS DISTINCT FROM EXCLUDED.key_status
            OR questions.verified IS DISTINCT FROM EXCLUDED.verified
            OR questions.quarantined IS DISTINCT FROM EXCLUDED.quarantined
            OR questions.visible_public IS DISTINCT FROM EXCLUDED.visible_public
            OR questions.content_version IS DISTINCT FROM EXCLUDED.content_version
        "#,
    )
    .bind(payload)
    .execute(pool)
    .await?;
    Ok(())
}

async fn upsert_flashcards_batch(pool: &PgPool, batch: &mut Vec<Value>) -> ImportResult<()> {
    if batch.is_empty() {
        return Ok(());
    }
    let payload = Value::Array(std::mem::take(batch));
    sqlx::query(
        r#"
        INSERT INTO flashcards (
            id, subject_id, course_id, chapter, topic, card_type, layer, difficulty,
            front, back, source_text, tags_json, verified, quarantined, active, updated_at
        )
        SELECT
            t.id,
            (SELECT id FROM subjects WHERE id = t.subject_id),
            t.course_id, t.chapter, t.topic, t.card_type, t.layer, t.difficulty,
            t.front, t.back, t.source_text, t.tags_json, FALSE, FALSE, TRUE, NOW()
        FROM jsonb_to_recordset($1::jsonb) AS t(
            id text,
            subject_id text,
            course_id text,
            chapter text,
            topic text,
            card_type text,
            layer text,
            difficulty text,
            front text,
            back text,
            source_text text,
            tags_json jsonb
        )
        ON CONFLICT (id) DO UPDATE SET
            subject_id = EXCLUDED.subject_id,
            course_id = EXCLUDED.course_id,
            chapter = EXCLUDED.chapter,
            topic = EXCLUDED.topic,
            card_type = EXCLUDED.card_type,
            layer = EXCLUDED.layer,
            difficulty = EXCLUDED.difficulty,
            front = EXCLUDED.front,
            back = EXCLUDED.back,
            source_text = EXCLUDED.source_text,
            tags_json = EXCLUDED.tags_json,
            verified = FALSE,
            quarantined = FALSE,
            active = TRUE,
            updated_at = NOW()
        WHERE
            flashcards.subject_id IS DISTINCT FROM EXCLUDED.subject_id
            OR flashcards.course_id IS DISTINCT FROM EXCLUDED.course_id
            OR flashcards.chapter IS DISTINCT FROM EXCLUDED.chapter
            OR flashcards.topic IS DISTINCT FROM EXCLUDED.topic
            OR flashcards.card_type IS DISTINCT FROM EXCLUDED.card_type
            OR flashcards.layer IS DISTINCT FROM EXCLUDED.layer
            OR flashcards.difficulty IS DISTINCT FROM EXCLUDED.difficulty
            OR flashcards.front IS DISTINCT FROM EXCLUDED.front
            OR flashcards.back IS DISTINCT FROM EXCLUDED.back
            OR flashcards.source_text IS DISTINCT FROM EXCLUDED.source_text
            OR flashcards.tags_json IS DISTINCT FROM EXCLUDED.tags_json
            OR flashcards.verified = TRUE
            OR flashcards.quarantined = TRUE
            OR flashcards.active = FALSE
        "#,
    )
    .bind(payload)
    .execute(pool)
    .await?;
    Ok(())
}

pub type ImportResult<T> = Result<T, Box<dyn Error + Send + Sync>>;

#[derive(Debug, Default)]
pub struct ImportSummary {
    pub levels: usize,
    pub subjects: usize,
    pub majors: usize,
    pub major_subjects: usize,
    pub arshad_imported: usize,
    pub arshad_corrupt_skipped: usize,
    pub phd_imported: usize,
    pub phd_corrupt_skipped: usize,
    pub flashcards_imported: usize,
    pub flashcards_skipped: usize,
    pub skipped: bool,
}

/// Expected content version keys. Bump a key whenever its import mapping
/// changes so existing deployments re-run the idempotent import once.
const CATALOG_VERSION_KEY: &str = "catalog-v1";
const ARSHAD_VERSION_KEY: &str = "bank-arshad-v2";
const PHD_VERSION_KEY: &str = "bank-phd-v2";
const FLASHCARDS_VERSION_KEY: &str = "flashcards-v1";

fn is_corrupt_explanation(text: &str) -> bool {
    text.contains("????")
}

fn str_field<'a>(item: &'a Value, keys: &[&str]) -> Option<&'a str> {
    for key in keys {
        if let Some(value) = item.get(*key).and_then(|v| v.as_str()) {
            let trimmed = value.trim();
            if !trimmed.is_empty() {
                return Some(trimmed);
            }
        }
    }
    None
}

fn i64_field(item: &Value, keys: &[&str]) -> Option<i64> {
    for key in keys {
        if let Some(value) = item.get(*key).and_then(|v| v.as_i64()) {
            return Some(value);
        }
    }
    None
}

fn bool_field(item: &Value, keys: &[&str]) -> Option<bool> {
    for key in keys {
        if let Some(value) = item.get(*key).and_then(|v| v.as_bool()) {
            return Some(value);
        }
    }
    None
}

fn array_field(value: &Value, keys: &[&str]) -> Vec<Value> {
    if let Some(items) = value.as_array() {
        return items.clone();
    }
    for key in keys {
        if let Some(items) = value.get(*key).and_then(|v| v.as_array()) {
            return items.clone();
        }
    }
    Vec::new()
}

fn map_exam_level(raw: Option<&str>, default_level: &str) -> String {
    match raw.unwrap_or("") {
        "دکتری" | "دکتری تخصصی" | "phd" | "doctorate" => "doctorate".to_string(),
        "ارشد" | "کارشناسی ارشد" | "arshad" | "master" => "master".to_string(),
        "کارشناسی" | "bachelor" => "bachelor".to_string(),
        _ => default_level.to_string(),
    }
}

/// Maps raw `courseSectionId` values from the question banks to canonical
/// catalog subject IDs. Mirrors `SUBJECT_TO_SECTIONS` in
/// `src/lib/subjectFilter.ts` so the server filters match the client.
///
/// Unknown/ambiguous sections return `None` instead of inventing a subject;
/// `phd_specialized` is mixed management content and must not be relabeled as
/// `research_methodology`.
pub fn map_subject_id(raw: &str) -> Option<&'static str> {
    match raw {
        "english" => Some("english"),
        "islamic" => Some("islamic"),
        "math_stats" => Some("math_stats"),
        "management_theories" | "human_resources" => Some("management_theories"),
        "economics" => Some("economics"),
        "or_production" | "operations_research" | "production" => Some("or_production"),
        "marketing" => Some("marketing"),
        "financial_management" | "investment_risk" | "accounting" | "public_finance" => {
            Some("financial_management")
        }
        "research_methodology" => Some("research_methodology"),
        "tourism_policy" => Some("tourism_policy"),
        "tourism_planning_management" => Some("tourism_planning_management"),
        _ => None,
    }
}

fn infer_subject_id(item: &Value) -> Option<String> {
    if let Some(section) = str_field(
        item,
        &[
            "courseSectionId",
            "course_section_id",
            "subjectId",
            "subject_id",
        ],
    ) {
        return map_subject_id(section).map(|s| s.to_string());
    }
    if let Some(course) = str_field(item, &["courseId", "course_id"]) {
        return course
            .split('.')
            .next()
            .and_then(map_subject_id)
            .map(|s| s.to_string());
    }
    None
}

pub async fn import_catalog(
    pool: &PgPool,
    root: &Path,
) -> ImportResult<(usize, usize, usize, usize)> {
    let mut levels_count = 0usize;
    let mut subjects_count = 0usize;
    let mut majors_count = 0usize;
    let mut major_subjects_count = 0usize;

    let levels_path = root.join("data/catalog/levels.json");
    if levels_path.exists() {
        let raw: Value = serde_json::from_str(&fs::read_to_string(&levels_path)?)?;
        let items = array_field(&raw, &["levels"]);
        for (idx, item) in items.iter().enumerate() {
            let Some(id) = item.get("id").and_then(|v| v.as_str()) else {
                continue;
            };
            let title = str_field(item, &["titleFa", "title_fa", "title"]).unwrap_or(id);
            let order =
                i64_field(item, &["order", "sortOrder", "sort_order"]).unwrap_or(idx as i64) as i32;
            let active = bool_field(item, &["active"]).unwrap_or(true);
            sqlx::query(
                r#"
                INSERT INTO exam_levels (id, title_fa, sort_order, active)
                VALUES ($1, $2, $3, $4)
                ON CONFLICT (id) DO UPDATE SET
                    title_fa = EXCLUDED.title_fa,
                    sort_order = EXCLUDED.sort_order,
                    active = EXCLUDED.active
                WHERE exam_levels.title_fa IS DISTINCT FROM EXCLUDED.title_fa
                   OR exam_levels.sort_order IS DISTINCT FROM EXCLUDED.sort_order
                   OR exam_levels.active IS DISTINCT FROM EXCLUDED.active
                "#,
            )
            .bind(id)
            .bind(title)
            .bind(order)
            .bind(active)
            .execute(pool)
            .await?;
            levels_count += 1;
        }
    }

    let subjects_path = root.join("data/catalog/subjects.json");
    if subjects_path.exists() {
        let raw: Value = serde_json::from_str(&fs::read_to_string(&subjects_path)?)?;
        let items = array_field(&raw, &["subjects"]);
        for item in &items {
            let Some(id) = item.get("id").and_then(|v| v.as_str()) else {
                continue;
            };
            let title = str_field(item, &["titleFa", "title_fa", "title"]).unwrap_or(id);
            let short =
                str_field(item, &["shortTitleFa", "short_title_fa", "shortTitle"]).unwrap_or(title);
            let hue = str_field(item, &["hue", "color"]).unwrap_or("#10b981");
            let active = bool_field(item, &["active"]).unwrap_or(true);
            sqlx::query(
                r#"
                INSERT INTO subjects (id, title_fa, short_title_fa, hue, active)
                VALUES ($1, $2, $3, $4, $5)
                ON CONFLICT (id) DO UPDATE SET
                    title_fa = EXCLUDED.title_fa,
                    short_title_fa = EXCLUDED.short_title_fa,
                    hue = EXCLUDED.hue,
                    active = EXCLUDED.active
                WHERE subjects.title_fa IS DISTINCT FROM EXCLUDED.title_fa
                   OR subjects.short_title_fa IS DISTINCT FROM EXCLUDED.short_title_fa
                   OR subjects.hue IS DISTINCT FROM EXCLUDED.hue
                   OR subjects.active IS DISTINCT FROM EXCLUDED.active
                "#,
            )
            .bind(id)
            .bind(title)
            .bind(short)
            .bind(hue)
            .bind(active)
            .execute(pool)
            .await?;
            subjects_count += 1;
        }
    }

    let majors_path = root.join("data/catalog/majors.json");
    if majors_path.exists() {
        let raw: Value = serde_json::from_str(&fs::read_to_string(&majors_path)?)?;
        let items = array_field(&raw, &["majors"]);
        for item in &items {
            let Some(id) = item.get("id").and_then(|v| v.as_str()) else {
                continue;
            };
            let level_id = str_field(item, &["levelId", "level_id"]);
            let title = str_field(item, &["titleFa", "title_fa", "title"]).unwrap_or(id);
            let family = str_field(item, &["family"]).unwrap_or("");
            let hint = str_field(item, &["hintFa", "hint_fa", "hint"]).unwrap_or("");
            let code = str_field(item, &["examCode", "exam_code"]);
            let active = bool_field(item, &["active"]).unwrap_or(true);
            if let Some(lvl) = level_id {
                let result = sqlx::query(
                    r#"
                    INSERT INTO majors (id, level_id, family, title_fa, hint_fa, exam_code, active)
                    SELECT $1, $2, $3, $4, $5, $6, $7
                    WHERE EXISTS (SELECT 1 FROM exam_levels WHERE id = $2)
                    ON CONFLICT (id) DO UPDATE SET
                        level_id = EXCLUDED.level_id,
                        title_fa = EXCLUDED.title_fa,
                        family = EXCLUDED.family,
                        hint_fa = EXCLUDED.hint_fa,
                        exam_code = EXCLUDED.exam_code,
                        active = EXCLUDED.active
                    WHERE majors.level_id IS DISTINCT FROM EXCLUDED.level_id
                       OR majors.title_fa IS DISTINCT FROM EXCLUDED.title_fa
                       OR majors.family IS DISTINCT FROM EXCLUDED.family
                       OR majors.hint_fa IS DISTINCT FROM EXCLUDED.hint_fa
                       OR majors.exam_code IS DISTINCT FROM EXCLUDED.exam_code
                       OR majors.active IS DISTINCT FROM EXCLUDED.active
                    "#,
                )
                .bind(id)
                .bind(lvl)
                .bind(family)
                .bind(title)
                .bind(hint)
                .bind(code)
                .bind(active)
                .execute(pool)
                .await?;
                if result.rows_affected() > 0 {
                    majors_count += 1;
                }
            }
        }
    }

    let mappings_path = root.join("data/catalog/mappings.json");
    if mappings_path.exists() {
        let raw: Value = serde_json::from_str(&fs::read_to_string(&mappings_path)?)?;
        if let Some(map) = raw.get("majorSubjects").and_then(|v| v.as_object()) {
            for (major_id, subjects_value) in map {
                let Some(subject_ids) = subjects_value.as_array() else {
                    continue;
                };
                for (idx, subject_value) in subject_ids.iter().enumerate() {
                    let Some(subject_id) = subject_value.as_str() else {
                        continue;
                    };
                    let result = sqlx::query(
                        r#"
                        INSERT INTO major_subjects (major_id, subject_id, sort_order)
                        SELECT $1, $2, $3
                        WHERE EXISTS (SELECT 1 FROM majors WHERE id = $1)
                          AND EXISTS (SELECT 1 FROM subjects WHERE id = $2)
                        ON CONFLICT (major_id, subject_id) DO UPDATE SET sort_order = EXCLUDED.sort_order
                        WHERE major_subjects.sort_order IS DISTINCT FROM EXCLUDED.sort_order
                        "#,
                    )
                    .bind(major_id)
                    .bind(subject_id)
                    .bind(idx as i32)
                    .execute(pool)
                    .await?;
                    if result.rows_affected() > 0 {
                        major_subjects_count += 1;
                    }
                }
            }
        }
    }

    Ok((
        levels_count,
        subjects_count,
        majors_count,
        major_subjects_count,
    ))
}

pub async fn import_question_bank(
    pool: &PgPool,
    path: &Path,
    default_level: &str,
    version_key: &str,
) -> ImportResult<(usize, usize)> {
    let raw_str = fs::read_to_string(path)?;
    let raw: Value = serde_json::from_str(raw_str.trim_start_matches('\u{feff}'))?;
    let items = array_field(&raw, &["questions"]);

    let mut imported = 0usize;
    let mut corrupt_skipped = 0usize;
    let mut batch: Vec<Value> = Vec::new();
    let mut batch_index: HashMap<String, usize> = HashMap::new();

    for item in &items {
        let Some(id) = item.get("id").and_then(|v| v.as_str()) else {
            continue;
        };
        let Some(stem) = str_field(item, &["questionText", "stem", "question", "text"]) else {
            continue;
        };

        let options = item.get("options").cloned().unwrap_or_else(|| json!([]));
        let correct_option =
            i64_field(item, &["correctOption", "correct_option", "answer"]).map(|n| n as i32);

        let raw_exp = str_field(item, &["explanation"]).unwrap_or("");
        let explanation = if is_corrupt_explanation(raw_exp) {
            corrupt_skipped += 1;
            ""
        } else {
            raw_exp
        };

        let trap = str_field(item, &["trapNote", "trap_note", "trap"]).unwrap_or("");
        let source = str_field(
            item,
            &[
                "sourceReference",
                "source_reference",
                "source",
                "source_text",
            ],
        )
        .unwrap_or("");
        let exam_year = i64_field(item, &["examYear", "year"]).map(|n| n as i32);
        let q_num = i64_field(item, &["bookletQuestionNumber", "questionNumber", "number"])
            .map(|n| n as i32);
        let exam_code = str_field(
            item,
            &["bookletCode", "booklet_code", "examCode", "exam_code"],
        );

        let level_id = map_exam_level(str_field(item, &["examLevel", "exam_level"]), default_level);
        let subject_id = infer_subject_id(item);

        let verification = str_field(
            item,
            &["verificationStatus", "verification_status", "key_status"],
        );
        let key_status = verification.unwrap_or("pending");
        let verified = bool_field(item, &["verified"]).unwrap_or(false);
        let explicit_quarantine = bool_field(item, &["quarantined"]).unwrap_or(false);
        let quarantined = explicit_quarantine
            || matches!(
                verification.unwrap_or(""),
                "no_correct_option" | "unresolved_after_research" | "source_defect"
            );
        let visible_public = !quarantined && correct_option.is_some();
        let accepted = item
            .get("acceptedCorrectOptions")
            .or_else(|| item.get("accepted_correct_options"))
            .cloned()
            .unwrap_or_else(|| json!([]));

        let record = json!({
            "id": id,
            "level_id": level_id,
            "subject_id": subject_id,
            "exam_year": exam_year,
            "exam_code": exam_code,
            "question_number": q_num,
            "stem": stem,
            "options_json": options,
            "correct_option": correct_option,
            "accepted_correct_options": accepted,
            "explanation": explanation,
            "trap_note": trap,
            "source_text": source,
            "key_status": key_status,
            "verified": verified,
            "quarantined": quarantined,
            "visible_public": visible_public,
            "content_version": version_key,
        });
        if let Some(&idx) = batch_index.get(id) {
            batch[idx] = record;
        } else {
            batch_index.insert(id.to_string(), batch.len());
            batch.push(record);
        }

        imported += 1;
        if batch.len() >= UPSERT_BATCH_SIZE {
            upsert_questions_batch(pool, &mut batch).await?;
            batch_index.clear();
        }
    }
    upsert_questions_batch(pool, &mut batch).await?;

    sqlx::query(
        r#"
        INSERT INTO content_versions (version_key, source_name, record_count, imported_at)
        VALUES ($1, $2, $3, NOW())
        ON CONFLICT (version_key) DO UPDATE SET
            record_count = EXCLUDED.record_count,
            imported_at = NOW()
        "#,
    )
    .bind(version_key)
    .bind(path.display().to_string())
    .bind(imported as i32)
    .execute(pool)
    .await?;

    Ok((imported, corrupt_skipped))
}

/// Imports flashcards exported from the built-in study deck.
/// Always stores cards as unverified and rejects image/corrupt cards so the
/// server never exposes quarantined media as text cards.
pub async fn import_flashcards(
    pool: &PgPool,
    path: &Path,
    version_key: &str,
) -> ImportResult<(usize, usize)> {
    let raw_str = fs::read_to_string(path)?;
    let raw: Value = serde_json::from_str(raw_str.trim_start_matches('\u{feff}'))?;
    let items = array_field(&raw, &["cards", "flashcards"]);

    let mut imported = 0usize;
    let mut skipped = 0usize;
    let mut batch: Vec<Value> = Vec::new();
    let mut batch_index: HashMap<String, usize> = HashMap::new();

    for item in &items {
        let Some(id) = item.get("id").and_then(|v| v.as_str()) else {
            skipped += 1;
            continue;
        };
        let Some(front) = str_field(item, &["front"]) else {
            skipped += 1;
            continue;
        };
        let Some(back) = str_field(item, &["back"]) else {
            skipped += 1;
            continue;
        };
        let has_image = front.to_ascii_lowercase().contains("<img")
            || back.to_ascii_lowercase().contains("<img")
            || is_corrupt_explanation(front)
            || is_corrupt_explanation(back);
        if has_image {
            skipped += 1;
            continue;
        }

        let subject_id = str_field(item, &["subjectId", "subject_id"]);
        let course_id = str_field(item, &["courseId", "course_id"]).unwrap_or("");
        let chapter = str_field(item, &["chapter"]).unwrap_or("");
        let topic = str_field(item, &["topic"]).unwrap_or("");
        let card_type = str_field(item, &["cardType", "card_type"]).unwrap_or("term");
        let layer = str_field(item, &["layer"]).unwrap_or("L1");
        let difficulty = str_field(item, &["difficulty"]).unwrap_or("basic");
        let source_text = str_field(item, &["sourceText", "source_text", "source"]).unwrap_or("");
        let tags = match item.get("tags") {
            Some(Value::Array(tags)) => Value::Array(tags.clone()),
            _ => json!([]),
        };

        let record = json!({
            "id": id,
            "subject_id": subject_id,
            "course_id": course_id,
            "chapter": chapter,
            "topic": topic,
            "card_type": card_type,
            "layer": layer,
            "difficulty": difficulty,
            "front": front,
            "back": back,
            "source_text": source_text,
            "tags_json": tags,
        });
        if let Some(&idx) = batch_index.get(id) {
            batch[idx] = record;
        } else {
            batch_index.insert(id.to_string(), batch.len());
            batch.push(record);
        }

        imported += 1;
        if batch.len() >= UPSERT_BATCH_SIZE {
            upsert_flashcards_batch(pool, &mut batch).await?;
            batch_index.clear();
        }
    }
    upsert_flashcards_batch(pool, &mut batch).await?;

    sqlx::query(
        r#"
        INSERT INTO content_versions (version_key, source_name, record_count, imported_at)
        VALUES ($1, $2, $3, NOW())
        ON CONFLICT (version_key) DO UPDATE SET
            record_count = EXCLUDED.record_count,
            imported_at = NOW()
        "#,
    )
    .bind(version_key)
    .bind(path.display().to_string())
    .bind(imported as i32)
    .execute(pool)
    .await?;

    Ok((imported, skipped))
}

/// Runs the full idempotent import when any expected version is missing.
/// Used by `main` so Altare App Hosting does not need a one-off shell command.
pub async fn import_if_needed(pool: &PgPool, root: &Path) -> ImportResult<ImportSummary> {
    let present: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM content_versions WHERE version_key IN ($1, $2, $3, $4)",
    )
    .bind(CATALOG_VERSION_KEY)
    .bind(ARSHAD_VERSION_KEY)
    .bind(PHD_VERSION_KEY)
    .bind(FLASHCARDS_VERSION_KEY)
    .fetch_one(pool)
    .await?;

    // کاتالوگ همیشه به‌صورت idempotent اجرا می‌شود تا رشته‌ها/درس‌های جدید
    // (مثل گردشگری دکتری) بدون ایمپورت مجدد بانک سؤال به دیتابیس اضافه شوند.
    let (levels, subjects, majors, major_subjects) = import_catalog(pool, root).await?;

    if present >= 4 {
        return Ok(ImportSummary {
            levels,
            subjects,
            majors,
            major_subjects,
            skipped: true,
            ..Default::default()
        });
    }

    let mut summary = ImportSummary {
        levels,
        subjects,
        majors,
        major_subjects,
        ..Default::default()
    };

    let arshad_path = root.join("content/questions/bank-official_traced_arshad.json");
    if arshad_path.exists() {
        let (imported, skipped) =
            import_question_bank(pool, &arshad_path, "master", ARSHAD_VERSION_KEY).await?;
        summary.arshad_imported = imported;
        summary.arshad_corrupt_skipped = skipped;
    }

    let phd_path = root.join("content/questions/bank-official_traced_phd.json");
    if phd_path.exists() {
        let (imported, skipped) =
            import_question_bank(pool, &phd_path, "doctorate", PHD_VERSION_KEY).await?;
        summary.phd_imported = imported;
        summary.phd_corrupt_skipped = skipped;
    }

    let flashcards_path = root.join("content/flashcards-bank.json");
    if flashcards_path.exists() {
        let (imported, skipped) =
            import_flashcards(pool, &flashcards_path, FLASHCARDS_VERSION_KEY).await?;
        summary.flashcards_imported = imported;
        summary.flashcards_skipped = skipped;
    }

    sqlx::query(
        r#"
        INSERT INTO content_versions (version_key, source_name, record_count, imported_at)
        VALUES ($1, 'data/catalog', $2, NOW())
        ON CONFLICT (version_key) DO UPDATE SET
            record_count = EXCLUDED.record_count,
            imported_at = NOW()
        "#,
    )
    .bind(CATALOG_VERSION_KEY)
    .bind((levels + subjects + majors) as i32)
    .execute(pool)
    .await?;

    Ok(summary)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_known_section_aliases_to_catalog_subjects() {
        assert_eq!(map_subject_id("operations_research"), Some("or_production"));
        assert_eq!(map_subject_id("production"), Some("or_production"));
        assert_eq!(
            map_subject_id("human_resources"),
            Some("management_theories")
        );
        assert_eq!(
            map_subject_id("investment_risk"),
            Some("financial_management")
        );
        assert_eq!(map_subject_id("accounting"), Some("financial_management"));
        assert_eq!(
            map_subject_id("public_finance"),
            Some("financial_management")
        );
        assert_eq!(map_subject_id("english"), Some("english"));
        assert_eq!(map_subject_id("tourism_policy"), Some("tourism_policy"));
    }

    #[test]
    fn leaves_ambiguous_sections_unmapped() {
        assert_eq!(map_subject_id("phd_specialized"), None);
        assert_eq!(map_subject_id("phd_aptitude"), None);
        assert_eq!(map_subject_id("entrepreneurship"), None);
        assert_eq!(map_subject_id("unknown_section"), None);
    }

    #[test]
    fn infer_subject_prefers_section_and_falls_back_to_mapped_course() {
        let with_section = json!({
            "courseSectionId": "operations_research",
            "courseId": "statistics.management"
        });
        assert_eq!(
            infer_subject_id(&with_section).as_deref(),
            Some("or_production")
        );

        let course_only = json!({ "courseId": "english.language" });
        assert_eq!(infer_subject_id(&course_only).as_deref(), Some("english"));

        let unmapped = json!({ "courseSectionId": "phd_specialized" });
        assert_eq!(infer_subject_id(&unmapped), None);
    }
}
