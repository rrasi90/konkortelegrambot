//! Standalone idempotent importer. The server also runs this automatically when
//! content versions are missing; this binary remains for manual re-imports.

#[allow(dead_code)]
#[path = "../importer.rs"]
mod importer;

use serde_json::json;
use sqlx::{PgPool, postgres::PgPoolOptions};
use std::{env, path::Path, time::Duration};

async fn run_import(pool: &PgPool) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let root_dir = env::var("REPO_ROOT").unwrap_or_else(|_| ".".to_string());
    let root = Path::new(&root_dir);

    let (levels, subjects, majors, major_subjects) = importer::import_catalog(pool, root).await?;

    let arshad_path = root.join("content/questions/bank-official_traced_arshad.json");
    let arshad_stats = if arshad_path.exists() {
        importer::import_question_bank(pool, &arshad_path, "master", "bank-arshad-v2").await?
    } else {
        (0, 0)
    };

    let phd_path = root.join("content/questions/bank-official_traced_phd.json");
    let phd_stats = if phd_path.exists() {
        importer::import_question_bank(pool, &phd_path, "doctorate", "bank-phd-v2").await?
    } else {
        (0, 0)
    };

    let flashcards_path = root.join("content/flashcards-bank.json");
    let flashcard_stats = if flashcards_path.exists() {
        importer::import_flashcards(pool, &flashcards_path, "flashcards-v1").await?
    } else {
        (0, 0)
    };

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

    println!(
        "{}",
        serde_json::to_string_pretty(&json!({
            "ok": true,
            "catalog": {
                "levels": levels,
                "subjects": subjects,
                "majors": majors,
                "majorSubjects": major_subjects
            },
            "arshad": { "imported": arshad_stats.0, "corruptExplanationsSkipped": arshad_stats.1 },
            "phd": { "imported": phd_stats.0, "corruptExplanationsSkipped": phd_stats.1 },
            "flashcards": { "imported": flashcard_stats.0, "skipped": flashcard_stats.1 }
        }))?
    );
    Ok(())
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    dotenvy::dotenv().ok();
    let database_url = env::var("DATABASE_URL")?;
    let pool = PgPoolOptions::new()
        .max_connections(4)
        .acquire_timeout(Duration::from_secs(10))
        .connect(&database_url)
        .await?;

    sqlx::migrate!("./migrations").run(&pool).await?;
    run_import(&pool).await?;
    Ok(())
}
