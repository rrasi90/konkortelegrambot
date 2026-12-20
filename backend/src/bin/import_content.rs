//! Idempotent content importer for AEL Konkor Backend (PostgreSQL 17).
//! Preserves canonical IDs, skips corrupt explanations containing `????`,
//! and records import counts in `content_versions`.

use serde_json::{json, Value};
use sqlx::{postgres::PgPoolOptions, PgPool};
use std::{env, fs, path::Path, time::Duration};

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

async fn import_catalog(pool: &PgPool, root: &Path) -> Result<(usize, usize, usize), Box<dyn std::error::Error>> {
    let mut levels_count = 0usize;
    let mut subjects_count = 0usize;
    let mut majors_count = 0usize;

    let levels_path = root.join("data/catalog/levels.json");
    if levels_path.exists() {
        let raw: Value = serde_json::from_str(&fs::read_to_string(&levels_path)?)?;
        let items = raw.as_array().cloned().unwrap_or_else(|| {
            raw.get("levels").and_then(|v| v.as_array()).cloned().unwrap_or_default()
        });
        for (idx, item) in items.iter().enumerate() {
            let Some(id) = item.get("id").and_then(|v| v.as_str()) else { continue };
            let title = item.get("title_fa").or_else(|| item.get("title")).and_then(|v| v.as_str()).unwrap_or(id);
            sqlx::query(
                r#"
                INSERT INTO exam_levels (id, title_fa, sort_order, active)
                VALUES ($1, $2, $3, TRUE)
                ON CONFLICT (id) DO UPDATE SET title_fa = EXCLUDED.title_fa, sort_order = EXCLUDED.sort_order
                "#,
            )
            .bind(id)
            .bind(title)
            .bind(idx as i32)
            .execute(pool)
            .await?;
            levels_count += 1;
        }
    }

    let subjects_path = root.join("data/catalog/subjects.json");
    if subjects_path.exists() {
        let raw: Value = serde_json::from_str(&fs::read_to_string(&subjects_path)?)?;
        let items = raw.as_array().cloned().unwrap_or_else(|| {
            raw.get("subjects").and_then(|v| v.as_array()).cloned().unwrap_or_default()
        });
        for item in &items {
            let Some(id) = item.get("id").and_then(|v| v.as_str()) else { continue };
            let title = item.get("title_fa").or_else(|| item.get("title")).and_then(|v| v.as_str()).unwrap_or(id);
            let short = item.get("short_title_fa").or_else(|| item.get("shortTitle")).and_then(|v| v.as_str()).unwrap_or(title);
            let hue = item.get("hue").or_else(|| item.get("color")).and_then(|v| v.as_str()).unwrap_or("#10b981");
            sqlx::query(
                r#"
                INSERT INTO subjects (id, title_fa, short_title_fa, hue, active)
                VALUES ($1, $2, $3, $4, TRUE)
                ON CONFLICT (id) DO UPDATE SET title_fa = EXCLUDED.title_fa, short_title_fa = EXCLUDED.short_title_fa, hue = EXCLUDED.hue
                "#,
            )
            .bind(id)
            .bind(title)
            .bind(short)
            .bind(hue)
            .execute(pool)
            .await?;
            subjects_count += 1;
        }
    }

    let majors_path = root.join("data/catalog/majors.json");
    if majors_path.exists() {
        let raw: Value = serde_json::from_str(&fs::read_to_string(&majors_path)?)?;
        let items = raw.as_array().cloned().unwrap_or_else(|| {
            raw.get("majors").and_then(|v| v.as_array()).cloned().unwrap_or_default()
        });
        for item in &items {
            let Some(id) = item.get("id").and_then(|v| v.as_str()) else { continue };
            let level_id = item.get("level_id").or_else(|| item.get("levelId")).and_then(|v| v.as_str());
            let title = item.get("title_fa").or_else(|| item.get("title")).and_then(|v| v.as_str()).unwrap_or(id);
            let family = item.get("family").and_then(|v| v.as_str()).unwrap_or("");
            let hint = item.get("hint_fa").or_else(|| item.get("hint")).and_then(|v| v.as_str()).unwrap_or("");
            let code = item.get("exam_code").or_else(|| item.get("examCode")).and_then(|v| v.as_str());
            if let Some(lvl) = level_id {
                sqlx::query(
                    r#"
                    INSERT INTO majors (id, level_id, family, title_fa, hint_fa, exam_code, active)
                    SELECT $1, $2, $3, $4, $5, $6, TRUE
                    WHERE EXISTS (SELECT 1 FROM exam_levels WHERE id = $2)
                    ON CONFLICT (id) DO UPDATE SET title_fa = EXCLUDED.title_fa, family = EXCLUDED.family, hint_fa = EXCLUDED.hint_fa
                    "#,
                )
                .bind(id)
                .bind(lvl)
                .bind(family)
                .bind(title)
                .bind(hint)
                .bind(code)
                .execute(pool)
                .await?;
                majors_count += 1;
            }
        }
    }

    Ok((levels_count, subjects_count, majors_count))
}

async fn import_question_bank(
    pool: &PgPool,
    path: &Path,
    default_level: &str,
    version_key: &str,
) -> Result<(usize, usize), Box<dyn std::error::Error>> {
    let raw_str = fs::read_to_string(path)?;
    let raw: Value = serde_json::from_str(&raw_str)?;
    let items = if let Some(arr) = raw.as_array() {
        arr.clone()
    } else if let Some(arr) = raw.get("questions").and_then(|v| v.as_array()) {
        arr.clone()
    } else {
        Vec::new()
    };

    let mut imported = 0usize;
    let mut corrupt_skipped = 0usize;

    for item in &items {
        let Some(id) = item.get("id").and_then(|v| v.as_str()) else { continue };
        let stem = item.get("stem").or_else(|| item.get("question")).or_else(|| item.get("text")).and_then(|v| v.as_str()).unwrap_or("").trim();
        if stem.is_empty() {
            continue;
        }

        let options = item.get("options").cloned().unwrap_or_else(|| json!([]));
        let correct_option = item
            .get("correctOption")
            .or_else(|| item.get("correct_option"))
            .or_else(|| item.get("answer"))
            .and_then(|v| v.as_i64())
            .map(|n| n as i32);

        let raw_exp = item.get("explanation").and_then(|v| v.as_str()).unwrap_or("").trim();
        let explanation = if is_corrupt_explanation(raw_exp) {
            corrupt_skipped += 1;
            ""
        } else {
            raw_exp
        };

        let trap = item.get("trapNote").or_else(|| item.get("trap")).and_then(|v| v.as_str()).unwrap_or("");
        let source = item.get("source").and_then(|v| v.as_str()).unwrap_or("");
        let exam_year = item.get("year").or_else(|| item.get("examYear")).and_then(|v| v.as_i64()).map(|n| n as i32);
        let q_num = item.get("number").or_else(|| item.get("questionNumber")).and_then(|v| v.as_i64()).map(|n| n as i32);
        let quarantined = item.get("quarantined").and_then(|v| v.as_bool()).unwrap_or(false);
        let verified = item.get("verified").and_then(|v| v.as_bool()).unwrap_or(false);
        let search_norm = normalize_persian(&format!("{stem} {explanation}"));
        let visible_public = !quarantined && correct_option.is_some();

        sqlx::query(
            r#"
            INSERT INTO questions (
                id, level_id, exam_year, question_number, stem, options_json,
                correct_option, explanation, trap_note, source_text,
                key_status, verified, quarantined, visible_public, search_text_norm, content_version
            )
            VALUES (
                $1, (SELECT id FROM exam_levels WHERE id = $2), $3, $4, $5, $6,
                $7, $8, $9, $10,
                CASE WHEN $7::int IS NOT NULL THEN 'official' ELSE 'pending' END,
                $11, $12, $13, $14, $15
            )
            ON CONFLICT (id) DO UPDATE SET
                stem = EXCLUDED.stem,
                options_json = EXCLUDED.options_json,
                correct_option = COALESCE(EXCLUDED.correct_option, questions.correct_option),
                explanation = CASE WHEN EXCLUDED.explanation <> '' THEN EXCLUDED.explanation ELSE questions.explanation END,
                trap_note = CASE WHEN EXCLUDED.trap_note <> '' THEN EXCLUDED.trap_note ELSE questions.trap_note END,
                source_text = CASE WHEN EXCLUDED.source_text <> '' THEN EXCLUDED.source_text ELSE questions.source_text END,
                quarantined = EXCLUDED.quarantined,
                visible_public = EXCLUDED.visible_public,
                search_text_norm = EXCLUDED.search_text_norm,
                content_version = EXCLUDED.content_version,
                updated_at = NOW()
            "#,
        )
        .bind(id)
        .bind(default_level)
        .bind(exam_year)
        .bind(q_num)
        .bind(stem)
        .bind(options)
        .bind(correct_option)
        .bind(explanation)
        .bind(trap)
        .bind(source)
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
        ON CONFLICT (version_key) DO UPDATE SET record_count = EXCLUDED.record_count, imported_at = NOW()
        "#,
    )
    .bind(version_key)
    .bind(path.display().to_string())
    .bind(imported as i32)
    .execute(pool)
    .await?;

    Ok((imported, corrupt_skipped))
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    dotenvy::dotenv().ok();
    let database_url = env::var("DATABASE_URL")?;
    let root_dir = env::var("REPO_ROOT").unwrap_or_else(|_| ".".to_string());
    let root = Path::new(&root_dir);

    let pool = PgPoolOptions::new()
        .max_connections(4)
        .acquire_timeout(Duration::from_secs(10))
        .connect(&database_url)
        .await?;

    sqlx::migrate!("./migrations").run(&pool).await?;

    let (levels, subjects, majors) = import_catalog(&pool, root).await?;

    let mut arshad_stats = (0usize, 0usize);
    let arshad_path = root.join("content/questions/bank-official_traced_arshad.json");
    if arshad_path.exists() {
        arshad_stats = import_question_bank(&pool, &arshad_path, "master", "bank-arshad-v1").await?;
    }

    let mut phd_stats = (0usize, 0usize);
    let phd_path = root.join("content/questions/bank-official_traced_phd.json");
    if phd_path.exists() {
        phd_stats = import_question_bank(&pool, &phd_path, "phd", "bank-phd-v1").await?;
    }

    println!(
        "{}",
        serde_json::to_string_pretty(&json!({
            "ok": true,
            "catalog": { "levels": levels, "subjects": subjects, "majors": majors },
            "arshad": { "imported": arshad_stats.0, "corruptExplanationsSkipped": arshad_stats.1 },
            "phd": { "imported": phd_stats.0, "corruptExplanationsSkipped": phd_stats.1 }
        }))?
    );

    Ok(())
}
