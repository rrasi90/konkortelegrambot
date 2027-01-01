use sqlx::{PgPool, postgres::PgPoolOptions};
use std::time::Duration;

/// Opens the connection pool and runs the migration chain.
///
/// Every pooled connection gets server-side timeouts so a stuck query or an
/// abandoned transaction can never pin a scarce connection on the small
/// Altare PostgreSQL instance:
/// - `statement_timeout = 15s`
/// - `idle_in_transaction_session_timeout = 30s`
pub async fn connect_and_migrate(
    database_url: &str,
    max_connections: u32,
) -> Result<PgPool, sqlx::Error> {
    let pool = PgPoolOptions::new()
        .max_connections(max_connections)
        .min_connections(1)
        .acquire_timeout(Duration::from_secs(10))
        .idle_timeout(Duration::from_secs(300))
        .max_lifetime(Duration::from_secs(1800))
        .after_connect(|conn, _meta| {
            Box::pin(async move {
                sqlx::query("SET statement_timeout = '15s'")
                    .execute(&mut *conn)
                    .await?;
                sqlx::query("SET idle_in_transaction_session_timeout = '30s'")
                    .execute(&mut *conn)
                    .await?;
                Ok(())
            })
        })
        .connect(database_url)
        .await?;

    sqlx::migrate!("./migrations").run(&pool).await?;
    Ok(pool)
}
