//! Idempotent catalog and question-bank importer shared by the server bootstrap
//! and the standalone `import_content` binary.
//!
//! Safety rules:
//! - Preserve canonical source IDs.
//! - Never invent or alter official keys; store the 0-based `correctOption` as-is.
//! - Skip corrupt explanations containing `????`.
//! - Never mark content `verified` unless the source explicitly says so.
//! - Quarantine unresolved/no-answer questions from public access.

use serde_json::{json, Value};
use sqlx::PgPool;
use std::{error::Error, fs, path::Path};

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
    pub skipped: bool,
}

fn normalize_persian(input: &str) -> String {
    input
        .replace('\u{064A}', "\u{06CC}")
        .replace('\u{0643}', "\u{06A9}")
        .replace('\u{200C}', " ")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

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

fn array_field<'a>(value: &'a Value, keys: &[&str]) -> Vec<Value> {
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

fn infer_subject_id(item: &Value) -> Option<String> {
    if let Some(section) = str_field(item, &["courseSectionId", "course_section_id", "subjectId", "subject_id"]) {
        return Some(section.to_string());
    }
    if let Some(course) = str_field(item, &["courseId", "course_id"]) {
        return course.split('.').next().map(|s| s.to_string());
    }
    None
}

pub async fn import_catalog(pool: &PgPool, root: &Path) -> ImportResult<(usize, usize, usize, usize)> {
    let mut levels_count = 0usize;
    let mut subjects_count = 0usize;
    let mut majors_count = 0usize;
    let mut major_subjects_count = 0usize;

    let levels_path = root.join("data/catalog/levels.json");
    if levels_path.exists() {
        let raw: Value = serde_json::from_str(&fs::read_to_string(&levels_path)?)?;
        let items = array_field(&raw, &["levels"]);
        for (idx, item) in items.iter().enumerate() {
            let Some(id) = item.get("id").and_then(|v| v.as_str()) else { continue };
            let title = str_field(item, &["titleFa", "title_fa", "title"]).unwrap_or(id);
            let order = i64_field(item, &["order", "sortOrder", "sort_order"]).unwrap_or(idx as i64) as i32;
            let active = bool_field(item, &["active"]).unwrap_or(true);
            sqlx::query(
                r#"
                INSERT INTO exam_levels (id, title_fa, sort_order, active)
                VALUES ($1, $2, $3, $4)
                ON CONFLICT (id) DO UPDATE SET
                    title_fa = EXCLUDED.title_fa,
                    sort_order = EXCLUDED.sort_order,
                    active = EXCLUDED.active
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
            let Some(id) = item.get("id").and_then(|v| v.as_str()) else { continue };
            let title = str_field(item, &["titleFa", "title_fa", "title"]).unwrap_or(id);
            let short = str_field(item, &["shortTitleFa", "short_title_fa", "shortTitle"]).unwrap_or(title);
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
            let Some(id) = item.get("id").and_then(|v| v.as_str()) else { continue };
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
                let Some(subject_ids) = subjects_value.as_array() else { continue };
                for (idx, subject_value) in subject_ids.iter().enumerate() {
                    let Some(subject_id) = subject_value.as_str() else { continue };
                    let result = sqlx::query(
                        r#"
                        INSERT INTO major_subjects (major_id, subject_id, sort_order)
                        SELECT $1, $2, $3
                        WHERE EXISTS (SELECT 1 FROM majors WHERE id = $1)
                          AND EXISTS (SELECT 1 FROM subjects WHERE id = $2)
                        ON CONFLICT (major_id, subject_id) DO UPDATE SET sort_order = EXCLUDED.sort_order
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

    Ok((levels_count, subjects_count, majors_count, major_subjects_count))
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

    for item in &items {
        let Some(id) = item.get("id").and_then(|v| v.as_str()) else { continue };
        let Some(stem) = str_field(item, &["questionText", "stem", "question", "text"]) else { continue };

        let options = item.get("options").cloned().unwrap_or_else(|| json!([]));
        let correct_option = i64_field(item, &["correctOption", "correct_option", "answer"])
            .map(|n| n as i32);

        let raw_exp = str_field(item, &["explanation"]).unwrap_or("");
        let explanation = if is_corrupt_explanation(raw_exp) {
            corrupt_skipped += 1;
            ""
        } else {
            raw_exp
        };

        let trap = str_field(item, &["trapNote", "trap_note", "trap"]).unwrap_or("");
        let source = str_field(item, &["sourceReference", "source_reference", "source", "source_text"]).unwrap_or("");
        let exam_year = i64_field(item, &["examYear", "year"]).map(|n| n as i32);
        let q_num = i64_field(item, &["bookletQuestionNumber", "questionNumber", "number"]).map(|n| n as i32);
        let exam_code = str_field(item, &["bookletCode", "booklet_code", "examCode", "exam_code"]);

        let level_id = map_exam_level(str_field(item, &["examLevel", "exam_level"]), default_level);
        let subject_id = infer_subject_id(item);

        let verification = str_field(item, &["verificationStatus", "verification_status", "key_status"]);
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
        let search_norm = normalize_persian(&format!("{stem} {explanation}"));

        sqlx::query(
            r#"
            INSERT INTO questions (
                id, level_id, subject_id, exam_year, exam_code, question_number,
                stem, options_json, correct_option, accepted_correct_options,
                explanation, trap_note, source_text, key_status, verified,
                quarantined, visible_public, search_text_norm, content_version
            )
            VALUES (
                $1,
                (SELECT id FROM exam_levels WHERE id = $2),
                (SELECT id FROM subjects WHERE id = $3),
                $4, $5, $6,
                $7, $8, $9, $10,
                $11, $12, $13, $14, $15,
                $16, $17, $18, $19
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
                search_text_norm = EXCLUDED.search_text_norm,
                content_version = EXCLUDED.content_version,
                updated_at = NOW()
            "#,
        )
        .bind(id)
        .bind(&level_id)
        .bind(subject_id.as_deref())
        .bind(exam_year)
        .bind(exam_code)
        .bind(q_num)
        .bind(stem)
        .bind(options)
        .bind(correct_option)
        .bind(accepted)
        .bind(explanation)
        .bind(trap)
        .bind(source)
        .bind(key_status)
        .bind(verified)
        .bind(quarantined)
        .bind(visible_public)
        .bind(search_norm)
        .bind(version_key)
        .execute(pool)
        .await?;

        imported += 1;
    }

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

/// Runs the full idempotent import when any expected version is missing.
/// Used by `main` so Altare App Hosting does not need a one-off shell command.
pub async fn import_if_needed(pool: &PgPool, root: &Path) -> ImportResult<ImportSummary> {
    let present: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM content_versions WHERE version_key IN ('catalog-v1', 'bank-arshad-v1', 'bank-phd-v1')",
    )
    .fetch_one(pool)
    .await?;

    // کاتالوگ همیشه به‌صورت idempotent اجرا می‌شود تا رشته‌ها/درس‌های جدید
    // (مثل گردشگری دکتری) بدون ایمپورت مجدد بانک سؤال به دیتابیس اضافه شوند.
    let (levels, subjects, majors, major_subjects) = import_catalog(pool, root).await?;

    if present >= 3 {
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
            import_question_bank(pool, &arshad_path, "master", "bank-arshad-v1").await?;
        summary.arshad_imported = imported;
        summary.arshad_corrupt_skipped = skipped;
    }

    let phd_path = root.join("content/questions/bank-official_traced_phd.json");
    if phd_path.exists() {
        let (imported, skipped) =
            import_question_bank(pool, &phd_path, "doctorate", "bank-phd-v1").await?;
        summary.phd_imported = imported;
        summary.phd_corrupt_skipped = skipped;
    }

    sqlx::query(
        r#"
        INSERT INTO content_versions (version_key, source_name, record_count, imported_at)
        VALUES ('catalog-v1', 'data/catalog', $1, NOW())
        ON CONFLICT (version_key) DO UPDATE SET
            record_count = EXCLUDED.record_count,
            imported_at = NOW()
        "#,
    )
    .bind((levels + subjects + majors) as i32)
    .execute(pool)
    .await?;

    Ok(summary)
}
